import { afterEach, describe, expect, it, vi } from 'vitest';
import { openaiAdapter } from './openai';
import { anthropicAdapter } from './anthropic';
import { PROVIDERS } from './index';

const sseBody = (lines: string[]) => new Response(lines.join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });
const data = (o: object) => `data: ${JSON.stringify(o)}\n\n`;
const tools = [{ name: 'add_items', description: 'add', parameters: { type: 'object' as const, properties: {} } }];

afterEach(() => vi.unstubAllGlobals());

describe('provider registry', () => {
  it('has unique ids and sensible defaults', () => {
    expect(new Set(PROVIDERS.map((p) => p.id)).size).toBe(PROVIDERS.length);
    for (const p of PROVIDERS) if (p.kind === 'openai' && !p.editableUrl) expect(p.baseUrl).toMatch(/^https:\/\//);
  });
});

describe('OpenAI-compatible adapter', () => {
  it('streams text, joins tool-call fragments, sends tool results and keeps history', async () => {
    const bodies: any[] = [];
    const replies = [
      sseBody([
        data({ choices: [{ delta: { content: 'Ok. ' } }] }),
        data({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'add_items', arguments: '{"page":' } }] } }] }),
        data({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '1}' } }] } }] }),
        'data: [DONE]\n\n',
      ]),
      sseBody([data({ choices: [{ delta: { content: 'Done.' } }] }), 'data: [DONE]\n\n']),
      sseBody([data({ choices: [{ delta: { content: 'Second turn.' } }] }), 'data: [DONE]\n\n']),
    ];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
      expect((init.headers as Record<string, string>).authorization).toBe('Bearer k');
      bodies.push(JSON.parse(init.body as string));
      return replies.shift()!;
    });

    const session = openaiAdapter.createSession({ apiKey: 'k', model: 'm', baseUrl: 'https://api.groq.com/openai/v1/', system: 'sys', tools });
    let text = '';
    const onTool = vi.fn(() => ({ ok: true }));
    await session.send(['hi'], { onText: (d) => (text += d), onTool }, new AbortController().signal);

    expect(text).toBe('Ok. Done.');
    expect(onTool).toHaveBeenCalledWith('add_items', { page: 1 });
    expect(bodies[0].tools[0]).toEqual({ type: 'function', function: tools[0] });
    expect(bodies[1].messages.slice(-2)).toEqual([
      { role: 'assistant', content: 'Ok. ', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'add_items', arguments: '{"page":1}' } }] },
      { role: 'tool', tool_call_id: 'c1', content: '{"ok":true}' },
    ]);

    await session.send(['again'], { onText: () => {}, onTool }, new AbortController().signal);
    // history: system, user, assistant(tool), tool, assistant, user
    expect(bodies[2].messages.map((m: { role: string }) => m.role)).toEqual(['system', 'user', 'assistant', 'tool', 'assistant', 'user']);
  });

  it('asks for a model and reports HTTP errors readably', async () => {
    const noModel = openaiAdapter.createSession({ apiKey: 'k', model: '', baseUrl: 'https://x/v1', system: '', tools });
    await expect(noModel.send(['x'], { onText: () => {}, onTool: () => ({}) }, new AbortController().signal)).rejects.toThrow(/Pick a model/);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'Invalid API Key' } }), { status: 401 }));
    const s = openaiAdapter.createSession({ apiKey: 'bad', model: 'm', baseUrl: 'https://x/v1', system: '', tools });
    await expect(s.send(['x'], { onText: () => {}, onTool: () => ({}) }, new AbortController().signal)).rejects.toThrow(/not valid/);
  });
});

describe('Anthropic adapter', () => {
  const ev = (type: string, o: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`;
  const message = (stop: string | null) => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });

  it('streams, runs tool_use blocks, returns tool_result in one user message, uses browser mode + fallback beta', async () => {
    const requests: { headers: Headers; body: any }[] = [];
    const replies = [
      [
        ev('message_start', { message: message(null) }),
        ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
        ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Adding. ' } }),
        ev('content_block_stop', { index: 0 }),
        ev('content_block_start', { index: 1, content_block: { type: 'tool_use', id: 'tu_1', name: 'add_items', input: {} } }),
        ev('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '{"page":2}' } }),
        ev('content_block_stop', { index: 1 }),
        ev('message_delta', { delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 5 } }),
        ev('message_stop', {}),
      ],
      [
        ev('message_start', { message: message(null) }),
        ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
        ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Done.' } }),
        ev('content_block_stop', { index: 0 }),
        ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 2 } }),
        ev('message_stop', {}),
      ],
    ];
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(input, init);
      requests.push({ headers: req.headers, body: JSON.parse(await req.text()) });
      return new Response(replies.shift()!.join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    });

    const session = anthropicAdapter.createSession({ apiKey: 'sk-ant-test', model: 'claude-opus-5-5', baseUrl: '', system: 'sys', tools });
    let text = '';
    const onTool = vi.fn(() => ({ ok: true }));
    await session.send(['hi'], { onText: (d) => (text += d), onTool }, new AbortController().signal);

    expect(text).toBe('Adding. Done.');
    expect(onTool).toHaveBeenCalledWith('add_items', { page: 2 });
    expect(requests[0].headers.get('anthropic-dangerous-direct-browser-access')).toBe('true');
    expect(requests[0].headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(requests[0].body.fallbacks).toBe('default');
    expect(requests[0].body.tools[0]).toMatchObject({ name: 'add_items', eager_input_streaming: true });
    expect(requests[0].body.temperature).toBeUndefined();
    const last = requests[1].body.messages.at(-1);
    expect(last).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu_1', content: '{"ok":true}' }] });
  });

  it('does not send the fallback beta to models without it', async () => {
    let body: any;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(input, init);
      body = JSON.parse(await req.text());
      return new Response(
        [ev('message_start', { message: message(null) }), ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }), ev('message_stop', {})].join(''),
        { status: 200, headers: { 'content-type': 'text/event-stream' } },
      );
    });
    const session = anthropicAdapter.createSession({ apiKey: 'k', model: 'claude-haiku-5-5', baseUrl: '', system: '', tools });
    await session.send(['hi'], { onText: () => {}, onTool: () => ({}) }, new AbortController().signal);
    expect(body.fallbacks).toBeUndefined();
  });
});
