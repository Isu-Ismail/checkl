/**
 * OpenAI-compatible Chat Completions adapter: OpenAI, Groq, OpenRouter, Ollama,
 * LM Studio and any other service that speaks the same API at its own base URL.
 *
 * - POST {baseUrl}/chat/completions with `stream: true` (SSE; `data: [DONE]` ends it).
 *   Text arrives in choices[0].delta.content; tool calls in choices[0].delta.tool_calls[]
 *   as fragments keyed by `index` ({id, function: {name, arguments}}), with the
 *   `arguments` JSON string split across chunks.
 * - Tools: [{type: 'function', function: {name, description, parameters}}].
 * - Tool results go back as {role: 'tool', tool_call_id, content: <JSON string>}.
 * - Auth: `Authorization: Bearer <key>` (omitted when no key, e.g. local Ollama).
 * - Models: GET {baseUrl}/models -> data[].id.
 */
import { MAX_TOOL_ROUNDS, ProviderError, errorFromResponse, parseSse, type ProviderAdapter } from './types';

type Msg =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

const trimSlash = (url: string) => url.replace(/\/+$/, '');

function headers(apiKey: string): Record<string, string> {
  return { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) };
}

async function post(baseUrl: string, apiKey: string, body: unknown, signal: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${trimSlash(baseUrl)}/chat/completions`, { method: 'POST', headers: headers(apiKey), body: JSON.stringify(body), signal });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new ProviderError(
      `Could not reach ${baseUrl}. Check the address; a local server (Ollama, LM Studio) must be running and allow this site (CORS / OLLAMA_ORIGINS).`,
    );
  }
  if (!res.ok || !res.body) throw await errorFromResponse(res);
  return res;
}

export const openaiAdapter: ProviderAdapter = {
  async listModels({ apiKey, baseUrl }, signal) {
    let res: Response;
    try {
      res = await fetch(`${trimSlash(baseUrl)}/models`, { headers: headers(apiKey), signal });
    } catch {
      throw new ProviderError(`Could not reach ${baseUrl}.`);
    }
    if (!res.ok) throw await errorFromResponse(res);
    const body = (await res.json()) as { data?: { id: string }[] };
    return (body.data ?? []).map((m) => m.id).sort();
  },

  createSession(config) {
    const history: Msg[] = [];
    const tools = config.tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.parameters } }));

    return {
      async send(parts, cb, signal) {
        if (!config.model) throw new ProviderError('Pick a model in the chat setup first.');
        const turn: Msg[] = [{ role: 'user', content: parts.join('\n\n') }];

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const res = await post(
            config.baseUrl,
            config.apiKey,
            { model: config.model, stream: true, messages: [{ role: 'system', content: config.system }, ...history, ...turn], tools, tool_choice: 'auto' },
            signal,
          );

          let text = '';
          const calls: ToolCall[] = [];
          for await (const chunk of parseSse(res.body!)) {
            if (chunk.error) throw new ProviderError(chunk.error.message ?? String(chunk.error));
            const delta = chunk.choices?.[0]?.delta;
            if (!delta) continue;
            if (typeof delta.content === 'string' && delta.content) {
              text += delta.content;
              cb.onText(delta.content);
            }
            for (const frag of (delta.tool_calls ?? []) as { index?: number; id?: string; function?: { name?: string; arguments?: string } }[]) {
              const i = frag.index ?? calls.length;
              calls[i] ??= { id: '', type: 'function', function: { name: '', arguments: '' } };
              if (frag.id) calls[i].id = frag.id;
              if (frag.function?.name) calls[i].function.name += frag.function.name;
              if (frag.function?.arguments) calls[i].function.arguments += frag.function.arguments;
            }
          }

          const done = calls.filter(Boolean);
          done.forEach((c, i) => (c.id ||= `call_${round}_${i}`));
          turn.push({ role: 'assistant', content: text || null, ...(done.length ? { tool_calls: done } : {}) });
          if (!done.length) {
            history.push(...turn);
            return;
          }

          for (const call of done) {
            let args: Record<string, unknown> = {};
            let result: Record<string, unknown>;
            try {
              args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
              result = await cb.onTool(call.function.name, args);
            } catch {
              result = { ok: false, error: 'arguments were not valid JSON; send the call again' };
            }
            turn.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
          }
        }
        throw new ProviderError('Stopped after too many tool steps in one answer.');
      },
    };
  },
};
