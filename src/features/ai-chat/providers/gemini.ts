/**
 * Gemini API (REST, v1beta) called straight from the browser with the user's own key.
 * - Key goes in the `x-goog-api-key` header, never in the URL.
 * - Streaming: POST models/{model}:streamGenerateContent?alt=sse; each SSE `data:` line is
 *   a GenerateContentResponse JSON object.
 * - Function calling: tools[].functionDeclarations[]; the model answers with
 *   parts[].functionCall {name, args, id?}; we reply with a `user` turn of
 *   parts[].functionResponse {name, response, id?}, then ask again, until it stops calling tools.
 * - The model's parts are kept exactly as received and sent back unchanged, so fields
 *   newer models attach (e.g. thought signatures) survive the round trip.
 * Docs: https://ai.google.dev/gemini-api/docs (check them when changing this file).
 */
import type { ToolDeclaration } from '$core/ai/tools';
import { MAX_TOOL_ROUNDS, ProviderError, errorFromResponse, parseSse, type ProviderAdapter } from './types';

export { parseSse };

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';

export type GeminiPart = Record<string, unknown> & {
  text?: string;
  thought?: boolean;
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string };
};
export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

/** Models this key can use for chat (names without the "models/" prefix). */
export async function listModels(apiKey: string, signal?: AbortSignal): Promise<string[]> {
  const res = await fetch(`${GEMINI_BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey }, signal });
  if (!res.ok) throw await errorFromResponse(res);
  const body = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  return (body.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && /gemini/i.test(m.name))
    .map((m) => m.name.replace(/^models\//, ''))
    .sort();
}

async function* streamOnce(apiKey: string, model: string, body: unknown, signal?: AbortSignal): AsyncGenerator<Record<string, any>> {
  const res = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) throw await errorFromResponse(res);
  yield* parseSse(res.body);
}

export interface TurnOptions {
  apiKey: string;
  model: string;
  system: string;
  /** conversation so far, including the new user turn as the last entry */
  contents: GeminiContent[];
  tools: ToolDeclaration[];
  signal?: AbortSignal;
  onText: (delta: string) => void;
  onTool: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>> | Record<string, unknown>;
  /** safety stop for tool loops */
  maxRounds?: number;
}

/** Run one user turn to completion (text + any number of tool rounds). Returns the full new history. */
export async function runTurn(opts: TurnOptions): Promise<GeminiContent[]> {
  const contents = [...opts.contents];
  const maxRounds = opts.maxRounds ?? MAX_TOOL_ROUNDS;

  for (let round = 0; round < maxRounds; round++) {
    const body = {
      systemInstruction: { parts: [{ text: opts.system }] },
      contents,
      tools: [{ functionDeclarations: opts.tools }],
      toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
      generationConfig: { temperature: 0.4 },
    };

    const parts: GeminiPart[] = [];
    let finish = '';
    for await (const chunk of streamOnce(opts.apiKey, opts.model, body, opts.signal)) {
      if (chunk.promptFeedback?.blockReason) throw new ProviderError(`Gemini blocked the request (${chunk.promptFeedback.blockReason}).`);
      const candidate = chunk.candidates?.[0];
      if (candidate?.finishReason) finish = candidate.finishReason;
      for (const part of (candidate?.content?.parts ?? []) as GeminiPart[]) {
        parts.push(part);
        if (typeof part.text === 'string' && !part.thought) opts.onText(part.text);
      }
    }

    if (parts.length) contents.push({ role: 'model', parts });
    const calls = parts.filter((p) => p.functionCall);
    if (!calls.length) {
      if (!parts.length && finish && finish !== 'STOP') throw new ProviderError(`Gemini stopped without an answer (${finish}).`);
      return contents;
    }

    const responses: GeminiPart[] = [];
    for (const part of calls) {
      const call = part.functionCall!;
      const response = await opts.onTool(call.name, call.args ?? {});
      responses.push({ functionResponse: { name: call.name, response, ...(call.id ? { id: call.id } : {}) } });
    }
    contents.push({ role: 'user', parts: responses });
  }
  throw new ProviderError('Stopped after too many tool steps in one answer.');
}

/** Gemini as a chat provider adapter (history kept in the session). */
export const geminiAdapter: ProviderAdapter = {
  listModels: ({ apiKey }, signal) => listModels(apiKey, signal),
  createSession(config) {
    let history: GeminiContent[] = [];
    return {
      async send(parts, cb, signal) {
        history = await runTurn({
          apiKey: config.apiKey,
          model: config.model,
          system: config.system,
          contents: [...history, { role: 'user', parts: parts.map((text) => ({ text })) }],
          tools: config.tools,
          signal,
          onText: cb.onText,
          onTool: cb.onTool,
        });
      },
    };
  },
};
