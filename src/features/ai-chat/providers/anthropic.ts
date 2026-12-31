/**
 * Anthropic (Claude) adapter using the official SDK (`@anthropic-ai/sdk`), loaded only
 * when this provider is used so it stays out of the main bundle.
 *
 * - Browser use: `dangerouslyAllowBrowser: true` (the SDK then sends the
 *   browser-access header). Safe here because the key is the user's own, typed into
 *   their own browser; checkl has no server.
 * - Streaming via `client.beta.messages.stream(...)`: text deltas through `.on('text')`,
 *   then `finalMessage()`. Tool calls come back as `tool_use` blocks when
 *   `stop_reason === 'tool_use'`; results go back in ONE user message of `tool_result`
 *   blocks. The assistant `content` is sent back unchanged (keeps thinking / fallback blocks).
 * - `eager_input_streaming: true` on our tools (tool inputs stream as they are written);
 *   inputs are still checked by core/ai/tools.ts, and tools only run on stop_reason
 *   'tool_use' (never on 'max_tokens' or 'refusal').
 * - Refusals: models that support it get the server-side fallback
 *   (beta `server-side-fallback-2026-07-01`, `fallbacks: 'default'`).
 * - No `temperature`: current models reject sampling parameters.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { MAX_TOOL_ROUNDS, ProviderError, httpHint, type ProviderAdapter } from './types';

export const ANTHROPIC_DEFAULT_MODEL = 'claude-opus-5-5';

/** Models that accept the server-side refusal fallback with `fallbacks: 'default'`. */
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);

type Sdk = typeof import('@anthropic-ai/sdk');
let sdk: Promise<Sdk> | null = null;
const loadSdk = () => (sdk ??= import('@anthropic-ai/sdk'));

async function client(apiKey: string): Promise<{ api: Anthropic; mod: Sdk }> {
  const mod = await loadSdk();
  const Ctor = mod.default;
  return { api: new Ctor({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 }), mod };
}

/** Turn SDK errors into readable ProviderErrors (typed classes, most specific first). */
function readable(e: unknown, mod: Sdk): unknown {
  const A = mod.default;
  if (e instanceof A.APIUserAbortError) return Object.assign(new Error('Stopped.'), { name: 'AbortError' });
  if (e instanceof A.AuthenticationError) return new ProviderError(httpHint(401, ''), 401);
  if (e instanceof A.PermissionDeniedError) return new ProviderError(httpHint(403, e.message), 403);
  if (e instanceof A.NotFoundError) return new ProviderError(httpHint(404, e.message), 404);
  if (e instanceof A.RateLimitError) return new ProviderError(httpHint(429, ''), 429);
  if (e instanceof A.APIConnectionError) return new ProviderError('Could not reach the Anthropic API. Check your connection.');
  if (e instanceof A.APIError) return new ProviderError(httpHint(e.status, e.message), e.status);
  return e;
}

export const anthropicAdapter: ProviderAdapter = {
  async listModels({ apiKey }) {
    const { api, mod } = await client(apiKey);
    try {
      const ids: string[] = [];
      for await (const m of api.models.list()) ids.push(m.id);
      return ids.sort();
    } catch (e) {
      throw readable(e, mod);
    }
  },

  createSession(config) {
    const history: Anthropic.Beta.BetaMessageParam[] = [];
    const tools: Anthropic.Beta.BetaTool[] = config.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Beta.BetaTool.InputSchema,
      eager_input_streaming: true,
    }));

    return {
      async send(parts, cb, signal) {
        const { api, mod } = await client(config.apiKey);
        const model = config.model || ANTHROPIC_DEFAULT_MODEL;
        const turn: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: parts.map((text) => ({ type: 'text' as const, text })) }];
        const fallback = FALLBACK_MODELS.has(model);

        try {
          for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
            const stream = api.beta.messages.stream(
              {
                model,
                max_tokens: 32000,
                system: config.system,
                messages: [...history, ...turn],
                tools,
                ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
              },
              { signal },
            );
            stream.on('text', (delta) => cb.onText(delta));
            const message = await stream.finalMessage();

            turn.push({ role: 'assistant', content: message.content });

            if (message.stop_reason === 'refusal') {
              throw new ProviderError('Claude declined this request. Try rephrasing it.');
            }
            if (message.stop_reason !== 'tool_use') {
              if (message.stop_reason === 'max_tokens') cb.onText('\n(The answer was cut off at the length limit.)');
              history.push(...turn);
              return;
            }

            const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
            for (const block of message.content) {
              if (block.type !== 'tool_use') continue;
              const input = block.input && typeof block.input === 'object' ? (block.input as Record<string, unknown>) : {};
              const result = await cb.onTool(block.name, input);
              results.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(result), ...(result.ok === false ? { is_error: true } : {}) });
            }
            turn.push({ role: 'user', content: results });
          }
          throw new ProviderError('Stopped after too many tool steps in one answer.');
        } catch (e) {
          throw readable(e, mod);
        }
      },
    };
  },
};
