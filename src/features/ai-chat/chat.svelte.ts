/**
 * In-app AI chat state. The conversation runs in the browser against the chosen
 * provider with the user's own key; tool calls change the open checklist through
 * core/ai/tools.ts. Each assistant answer is one undo step (store.checkpoint before
 * and after) and keeps a snapshot so its own "Undo" button can restore it.
 *
 * Storage:
 *   checkl:v1:ai              {provider, remember, models: {id: model}, baseUrls: {id: url}}
 *   checkl:v1:ai-key:<id>     API key per provider: localStorage when "remember" is on,
 *                             else sessionStorage (gone when the tab closes).
 * Keys are never put in a URL and only ever sent to the provider's API.
 */
import { app } from '$core/state/store.svelte';
import { TOOL_DECLARATIONS, outline, runTool } from '$core/ai/tools';
import { reviveDoc } from '$core/model/validate';
import { ADAPTERS, PROVIDERS, providerInfo, type ProviderId, type ProviderInfo } from './providers';
import type { ChatSession } from './providers/types';
import { SYSTEM_PROMPT } from './systemPrompt';

const PREFS_KEY = 'checkl:v1:ai';
const keyName = (id: ProviderId) => `checkl:v1:ai-key:${id}`;
const LEGACY_KEY = 'checkl:v1:ai-key';

interface Prefs {
  provider?: ProviderId;
  remember?: boolean;
  models?: Partial<Record<ProviderId, string>>;
  baseUrls?: Partial<Record<ProviderId, string>>;
  /** legacy (Gemini-only version) */
  model?: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  /** one-line summaries of the tool calls made in this answer */
  actions: string[];
  error?: string;
  pending?: boolean;
  /** doc JSON before this answer changed it (enables "Undo") */
  undo?: string;
  /** "Claude · claude-opus-5-5" */
  by?: string;
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

class ChatState {
  open = $state(false);
  messages = $state<ChatMessage[]>([]);
  busy = $state(false);

  provider = $state<ProviderId>('gemini');
  remember = $state(true);
  keys = $state<Partial<Record<ProviderId, string>>>({});
  models = $state<Partial<Record<ProviderId, string>>>({});
  baseUrls = $state<Partial<Record<ProviderId, string>>>({});

  modelList = $state<string[]>([]);
  modelsError = $state('');
  modelsLoading = $state(false);

  private session: ChatSession | null = null;
  private sessionKey = '';
  private docId: string | null | undefined = undefined;
  /** doc JSON the model last saw; when it differs, the next message re-sends the checklist */
  private seen = '';
  private notes: string[] = [];
  private abort: AbortController | null = null;
  private seq = 0;
  private loaded = false;

  // ---- current provider view ----
  get info(): ProviderInfo {
    return providerInfo(this.provider);
  }
  get apiKey(): string {
    return this.keys[this.provider] ?? '';
  }
  get model(): string {
    return this.models[this.provider] || this.info.defaultModel;
  }
  get baseUrl(): string {
    return this.baseUrls[this.provider] ?? this.info.baseUrl;
  }
  /** Enough configured to send a message. */
  get ready(): boolean {
    const i = this.info;
    return (!i.needsKey || !!this.apiKey) && (i.kind !== 'openai' || !!this.baseUrl);
  }

  load() {
    if (this.loaded) return;
    this.loaded = true;
    const prefs = safe(() => JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}'), {}) as Prefs;
    if (prefs.provider && PROVIDERS.some((p) => p.id === prefs.provider)) this.provider = prefs.provider;
    if (typeof prefs.remember === 'boolean') this.remember = prefs.remember;
    this.models = { ...(prefs.models ?? {}) };
    this.baseUrls = { ...(prefs.baseUrls ?? {}) };
    if (prefs.model && !this.models.gemini) this.models.gemini = prefs.model; // legacy

    const keys: Partial<Record<ProviderId, string>> = {};
    for (const p of PROVIDERS) {
      const k = safe(() => localStorage.getItem(keyName(p.id)) ?? sessionStorage.getItem(keyName(p.id)), null);
      if (k) keys[p.id] = k;
    }
    const legacy = safe(() => localStorage.getItem(LEGACY_KEY) ?? sessionStorage.getItem(LEGACY_KEY), null);
    if (legacy && !keys.gemini) {
      keys.gemini = legacy;
      safe(() => {
        (localStorage.getItem(LEGACY_KEY) ? localStorage : sessionStorage).setItem(keyName('gemini'), legacy);
        localStorage.removeItem(LEGACY_KEY);
        sessionStorage.removeItem(LEGACY_KEY);
      }, undefined);
    }
    this.keys = keys;
  }

  private savePrefs() {
    const prefs: Prefs = { provider: this.provider, remember: this.remember, models: this.models, baseUrls: this.baseUrls };
    safe(() => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)), undefined);
  }

  /** Save the setup for one provider and make it the active one. */
  configure(id: ProviderId, opts: { key: string; remember: boolean; model: string; baseUrl?: string }) {
    const key = opts.key.trim();
    this.provider = id;
    this.remember = opts.remember;
    this.keys = { ...this.keys, [id]: key || undefined };
    this.models = { ...this.models, [id]: opts.model.trim() || undefined };
    if (opts.baseUrl !== undefined) this.baseUrls = { ...this.baseUrls, [id]: opts.baseUrl.trim() || undefined };
    safe(() => {
      localStorage.removeItem(keyName(id));
      sessionStorage.removeItem(keyName(id));
      if (key) (opts.remember ? localStorage : sessionStorage).setItem(keyName(id), key);
    }, undefined);
    this.savePrefs();
  }

  forgetKey(id: ProviderId) {
    this.keys = { ...this.keys, [id]: undefined };
    safe(() => {
      localStorage.removeItem(keyName(id));
      sessionStorage.removeItem(keyName(id));
    }, undefined);
    if (id === this.provider) this.modelList = [];
  }

  /** Load the model list for a provider with the given key/URL (the setup form's values). */
  async loadModels(id: ProviderId, key: string, baseUrl: string) {
    this.modelsError = '';
    this.modelList = [];
    const info = providerInfo(id);
    if (info.needsKey && !key) return;
    this.modelsLoading = true;
    try {
      this.modelList = await ADAPTERS[info.kind].listModels({ apiKey: key, baseUrl: baseUrl || info.baseUrl });
      if (!this.modelList.length) this.modelsError = 'No models returned. Type a model name.';
    } catch (e) {
      this.modelsError = e instanceof Error ? e.message : String(e);
    } finally {
      this.modelsLoading = false;
    }
  }

  /** Start over: forget the conversation (the checklist is not touched). */
  reset() {
    this.stop();
    this.messages = [];
    this.session = null;
    this.seen = '';
    this.notes = [];
  }

  stop() {
    this.abort?.abort();
    this.abort = null;
  }

  async send(text: string) {
    text = text.trim();
    if (!text || this.busy || !this.ready) return;

    // A new conversation per checklist; a fresh model session when the setup changed.
    if (this.docId !== app.currentId) {
      this.reset();
      this.docId = app.currentId;
    }
    const key = `${this.provider}|${this.model}|${this.baseUrl}|${this.apiKey}`;
    if (!this.session || key !== this.sessionKey) {
      this.session = ADAPTERS[this.info.kind].createSession({
        apiKey: this.apiKey,
        model: this.model,
        baseUrl: this.baseUrl,
        system: SYSTEM_PROMPT,
        tools: TOOL_DECLARATIONS,
      });
      this.sessionKey = key;
      this.seen = '';
    }

    const user: ChatMessage = { id: ++this.seq, role: 'user', text, actions: [] };
    const reply: ChatMessage = {
      id: ++this.seq,
      role: 'assistant',
      text: '',
      actions: [],
      pending: true,
      by: `${this.info.label} · ${this.model || '?'}`,
    };
    this.messages = [...this.messages, user, reply];
    const msg = this.messages[this.messages.length - 1]; // reactive proxy of `reply`

    // Give the model the current checklist when it has not seen this version yet.
    const parts: string[] = [];
    if (JSON.stringify(app.doc) !== this.seen) parts.push(`Current checklist (JSON with item ids):\n${JSON.stringify(outline(app.doc))}`);
    parts.push(...this.notes, text);
    this.notes = [];

    app.checkpoint();
    const before = JSON.stringify(app.doc);
    let changed = false;

    this.busy = true;
    this.abort = new AbortController();
    try {
      await this.session.send(
        parts,
        {
          onText: (delta) => (msg.text += delta),
          onTool: (name, args) => {
            const r = runTool(app.doc, name, args);
            if (r.changed) changed = true;
            if (name !== 'get_checklist') msg.actions.push(r.summary);
            return r.result;
          },
        },
        this.abort.signal,
      );
      this.seen = JSON.stringify(app.doc);
    } catch (e) {
      msg.error = (e as Error)?.name === 'AbortError' ? 'Stopped.' : e instanceof Error ? e.message : String(e);
      // The model's history for this turn may be incomplete: start a fresh session next time.
      this.session = null;
      this.seen = '';
    } finally {
      this.busy = false;
      this.abort = null;
      msg.pending = false;
      app.checkpoint(); // the whole answer = one undo step
      if (changed) msg.undo = before;
      if (!msg.text && !msg.error && msg.actions.length) msg.text = 'Done.';
    }
  }

  /** Restore the checklist as it was before this answer. */
  undo(message: ChatMessage) {
    if (!message.undo) return;
    const doc = reviveDoc(JSON.parse(message.undo));
    if (!doc) return;
    app.replaceDoc(doc);
    message.undo = undefined;
    this.notes.push('(The user undid your previous changes.)');
    app.toast('Undid the AI changes.');
  }
}

export const chat = new ChatState();
