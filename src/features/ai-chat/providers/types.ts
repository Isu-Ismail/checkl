/**
 * Provider adapter contract for the in-app AI chat. Each adapter turns one user turn
 * into API calls (streaming text, running tool calls through `onTool` until the model
 * stops), keeping its own provider-specific history inside the session object.
 */
import type { ToolDeclaration } from '$core/ai/tools';

export type ApiKind = 'gemini' | 'openai' | 'anthropic';

export interface TurnCallbacks {
  onText: (delta: string) => void;
  onTool: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>> | Record<string, unknown>;
}

export interface SessionConfig {
  apiKey: string;
  model: string;
  /** API base URL (OpenAI-compatible providers) */
  baseUrl: string;
  system: string;
  tools: ToolDeclaration[];
}

export interface ChatSession {
  /** Run one user turn (text parts, sent together) to completion. Throws ProviderError. */
  send(parts: string[], cb: TurnCallbacks, signal: AbortSignal): Promise<void>;
}

export interface ProviderAdapter {
  createSession(config: SessionConfig): ChatSession;
  listModels(config: Pick<SessionConfig, 'apiKey' | 'baseUrl'>, signal?: AbortSignal): Promise<string[]>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Readable hint for common HTTP failures, shared by the adapters. */
export function httpHint(status: number | undefined, detail: string): string {
  const hint =
    status === 401 || (status === 400 && /api.?key/i.test(detail))
      ? 'The API key is not valid. Check it in the chat setup.'
      : status === 403
        ? 'This key is not allowed to use that API or model.'
        : status === 404
          ? 'That model (or address) is not available for this key. Pick another model.'
          : status === 429
            ? 'Rate limit or quota reached. Wait a moment and try again.'
            : status === 402
              ? 'The account has no credit left.'
              : '';
  return [hint, detail || (status ? `HTTP ${status}` : '')].filter(Boolean).join(' ');
}

/** Parse an SSE byte stream into the JSON objects of its `data:` lines. */
export async function* parseSse(stream: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, any>> {
  const reader = stream.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = '';
  const flush = function* (block: string) {
    const data = block
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n');
    if (data && data !== '[DONE]') yield JSON.parse(data);
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let at: number;
    while ((at = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const block = buffer.slice(0, at);
      buffer = buffer.slice(at).replace(/^\r?\n\r?\n/, '');
      yield* flush(block);
    }
  }
  if (buffer.trim()) yield* flush(buffer);
}

export async function errorFromResponse(res: Response): Promise<ProviderError> {
  let detail = '';
  try {
    const body = await res.json();
    detail = body?.error?.message ?? body?.message ?? (typeof body?.error === 'string' ? body.error : '');
  } catch {
    // not JSON
  }
  return new ProviderError(httpHint(res.status, detail), res.status);
}

export const MAX_TOOL_ROUNDS = 10;
