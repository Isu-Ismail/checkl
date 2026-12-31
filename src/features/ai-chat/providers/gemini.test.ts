import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSse, runTurn, type GeminiContent } from './gemini';

const sse = (...events: object[]) =>
  new Response(events.map((e) => `data: ${JSON.stringify(e)}\r\n\r\n`).join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });

const textChunk = (text: string) => ({ candidates: [{ content: { role: 'model', parts: [{ text }] } }] });

afterEach(() => vi.unstubAllGlobals());

describe('parseSse', () => {
  it('splits events across chunk boundaries', async () => {
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('data: {"a":1}\n\nda'));
        c.enqueue(enc.encode('ta: {"b":2}\n\n'));
        c.close();
      },
    });
    const out = [];
    for await (const e of parseSse(body)) out.push(e);
    expect(out).toEqual([{ a: 1 }, { b: 2 }]);
  });
});

describe('runTurn', () => {
  it('streams text, runs tool calls, echoes model parts and sends function responses', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const replies = [
      sse(
        textChunk('Adding it. '),
        { candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'add_items', args: { page: 1, items: [{ text: 'x' }] } }, thoughtSignature: 'sig-1' }] } }] },
      ),
      sse(textChunk('Done.'), { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [] } }] }),
    ];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return replies.shift()!;
    });

    let text = '';
    const tool = vi.fn(() => ({ ok: true }));
    const history: GeminiContent[] = [{ role: 'user', parts: [{ text: 'add x' }] }];
    const out = await runTurn({ apiKey: 'k', model: 'm', system: 'sys', contents: history, tools: [], onText: (d) => (text += d), onTool: tool });

    expect(text).toBe('Adding it. Done.');
    expect(tool).toHaveBeenCalledWith('add_items', { page: 1, items: [{ text: 'x' }] });
    expect(calls[0].url).toContain('/models/m:streamGenerateContent?alt=sse');
    expect(calls[0].url).not.toContain('key=');
    expect((calls[0].init.headers as Record<string, string>)['x-goog-api-key']).toBe('k');

    const second = JSON.parse(calls[1].init.body as string);
    // model parts sent back unchanged (signature kept), then the function response
    expect(second.contents[1].parts[1].thoughtSignature).toBe('sig-1');
    expect(second.contents[2]).toEqual({ role: 'user', parts: [{ functionResponse: { name: 'add_items', response: { ok: true } } }] });
    expect(out.at(-1)!.role).toBe('model');
  });

  it('turns HTTP errors into readable messages', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'API key not valid.' } }), { status: 400 }));
    await expect(
      runTurn({ apiKey: 'bad', model: 'm', system: '', contents: [], tools: [], onText: () => {}, onTool: () => ({}) }),
    ).rejects.toThrow(/not valid/);
  });
});
