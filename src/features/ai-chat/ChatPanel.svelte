<!--
  In-app AI chat. Talks to Gemini straight from the browser with the user's own key and
  edits the open checklist live through tools. Works in View and Edit mode.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { chat, type ChatMessage } from './chat.svelte';
  import { PROVIDERS, providerInfo, type ProviderId } from './providers';

  let { onclose, onprompt }: { onclose: () => void; onprompt: () => void } = $props();

  let input = $state('');
  let showSetup = $state(false);
  let providerDraft = $state<ProviderId>('gemini');
  let keyDraft = $state('');
  let rememberDraft = $state(true);
  let modelDraft = $state('');
  let urlDraft = $state('');
  const draftInfo = $derived(providerInfo(providerDraft));
  let list = $state<HTMLDivElement>();
  let box = $state<HTMLTextAreaElement>();

  const needsSetup = $derived(!chat.ready);
  const setupOpen = $derived(needsSetup || showSetup);

  const suggestions = [
    'Make a 2-page checklist for moving to a new flat',
    'Add a step about backups after the first step',
    'Number the steps and put the checkboxes on the right',
    'Split this into one page per heading',
  ];

  // Load the saved setup once; untracked so later saves don't reset the form.
  $effect(() => {
    untrack(() => {
      chat.load();
      fillDrafts(chat.provider);
    });
  });

  /** Put the saved setup of a provider into the form. */
  function fillDrafts(id: ProviderId) {
    const info = providerInfo(id);
    providerDraft = id;
    keyDraft = chat.keys[id] ?? '';
    rememberDraft = chat.remember;
    modelDraft = chat.models[id] || info.defaultModel;
    urlDraft = chat.baseUrls[id] ?? info.baseUrl;
    chat.modelList = [];
    chat.modelsError = '';
    if (!info.needsKey || keyDraft) void chat.loadModels(id, keyDraft, urlDraft);
  }

  // Keep the newest message in view while it streams.
  $effect(() => {
    void chat.messages.length;
    void chat.messages.at(-1)?.text;
    void tick().then(() => list?.scrollTo({ top: list.scrollHeight }));
  });

  function openSetup() {
    fillDrafts(chat.provider);
    showSetup = true;
  }

  const canSave = $derived(
    (!draftInfo.needsKey || !!keyDraft.trim()) && (draftInfo.kind !== 'openai' || !!urlDraft.trim()) && (!!modelDraft.trim() || draftInfo.kind === 'gemini' || draftInfo.kind === 'anthropic'),
  );

  async function saveSetup(e: SubmitEvent) {
    e.preventDefault();
    if (!canSave) return;
    chat.configure(providerDraft, { key: keyDraft, remember: rememberDraft, model: modelDraft, baseUrl: draftInfo.editableUrl ? urlDraft : undefined });
    showSetup = false;
    await tick();
    box?.focus();
  }

  async function submit(e?: Event) {
    e?.preventDefault();
    const text = input;
    if (!text.trim() || chat.busy) return;
    input = '';
    await chat.send(text);
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      void submit();
    } else if (e.key === 'Escape' && chat.busy) {
      chat.stop();
    }
  }

  const isLast = (m: ChatMessage) => chat.messages.at(-1)?.id === m.id;
</script>

<section class="flex h-full min-h-0 flex-col gap-3" aria-label="AI chat">
  <header class="flex items-center justify-between gap-2">
    <h2 class="flex items-center gap-2 text-base font-bold"><Icon name="sparkles" size={18} /> AI chat</h2>
    <div class="flex items-center gap-1.5">
      {#if !needsSetup}
        <button class="chip max-w-[170px] truncate" type="button" title={`${chat.info.label} · ${chat.model} (change)`} onclick={openSetup}>
          {chat.info.label.split(' ')[0]} · <span class="truncate font-mono">{chat.model}</span>
        </button>
      {/if}
      <button class="icon-btn" type="button" title="New conversation" aria-label="New conversation" disabled={!chat.messages.length} onclick={() => chat.reset()}>
        <Icon name="undo" size={15} />
      </button>
      <button class="icon-btn" type="button" title="Provider, key and model" aria-label="Provider, key and model" onclick={openSetup}><Icon name="key" size={15} /></button>
      <button class="icon-btn icon-btn-danger" type="button" title="Close" aria-label="Close AI chat" onclick={onclose}><Icon name="panelClose" size={16} /></button>
    </div>
  </header>

  {#if setupOpen}
    <form class="flex flex-col gap-3 overflow-auto rounded-soft-sm border-2 border-ink bg-surface p-3" onsubmit={saveSetup}>
      <p class="text-sm">
        Use <b>your own API key</b> from any provider below. Requests go straight from this browser to that provider; checkl has no
        server and never sees the key or your checklist.
      </p>

      <label class="flex flex-col gap-1">
        <span class="label mb-0">Provider</span>
        <select class="field text-sm" value={providerDraft} onchange={(e) => fillDrafts((e.currentTarget as HTMLSelectElement).value as ProviderId)}>
          {#each PROVIDERS as p (p.id)}
            <option value={p.id}>{p.label}{chat.keys[p.id] ? ' ✓' : ''}</option>
          {/each}
        </select>
        {#if draftInfo.note}<span class="hint text-xs">{draftInfo.note}</span>{/if}
      </label>

      {#if draftInfo.keyUrl}
        <a class="btn btn-sm self-start" href={draftInfo.keyUrl} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} /> Get a {draftInfo.label.split(' (')[0]} API key</a>
      {/if}

      {#if draftInfo.editableUrl}
        <label class="flex flex-col gap-1">
          <span class="label mb-0">API address</span>
          <input class="field font-mono text-sm" type="url" placeholder="https://…/v1" spellcheck="false" bind:value={urlDraft} />
          <span class="hint text-xs">The base URL that ends before <code>/chat/completions</code>.</span>
        </label>
      {/if}

      <label class="flex flex-col gap-1">
        <span class="label mb-0">API key {#if !draftInfo.needsKey}<span class="hint font-normal">(optional)</span>{/if}</span>
        <input class="field font-mono text-sm" type="password" autocomplete="off" spellcheck="false" placeholder={draftInfo.keyPlaceholder} bind:value={keyDraft} />
      </label>
      <label class="flex items-center gap-2 text-sm">
        <input type="checkbox" bind:checked={rememberDraft} />
        Remember keys in this browser <span class="hint">(off = forget when the tab closes)</span>
      </label>

      <label class="flex flex-col gap-1">
        <span class="flex items-center justify-between gap-2">
          <span class="label mb-0">Model</span>
          <button
            class="btn btn-sm"
            type="button"
            disabled={chat.modelsLoading || (draftInfo.needsKey && !keyDraft.trim())}
            onclick={() => chat.loadModels(providerDraft, keyDraft.trim(), urlDraft.trim())}
          >
            {chat.modelsLoading ? 'Loading…' : 'Load models'}
          </button>
        </span>
        <input class="field font-mono text-sm" list="ai-models" placeholder={draftInfo.defaultModel || 'pick or type a model'} spellcheck="false" bind:value={modelDraft} />
        <datalist id="ai-models">
          {#each chat.modelList as m (m)}<option value={m}></option>{/each}
        </datalist>
        <span class={['text-xs', chat.modelsError ? 'text-ink' : 'hint']}>
          {chat.modelsError || (chat.modelList.length ? `${chat.modelList.length} models available — the model must support tool calling.` : 'Enter the key, then load the model list.')}
        </span>
      </label>

      <div class="flex flex-wrap gap-2">
        <button class="btn btn-sm btn-mint" type="submit" disabled={!canSave}>Use {draftInfo.label.split(' (')[0]}</button>
        {#if !needsSetup}
          <button class="btn btn-sm" type="button" onclick={() => (showSetup = false)}>Cancel</button>
        {/if}
        {#if chat.keys[providerDraft]}
          <button class="btn btn-sm btn-coral ml-auto" type="button" onclick={() => { chat.forgetKey(providerDraft); keyDraft = ''; }}>Forget key</button>
        {/if}
      </div>
      <button class="text-left text-xs text-muted underline" type="button" onclick={onprompt}>No key? Copy a prompt for an AI chat instead.</button>
    </form>
  {:else}
    <div class="flex min-h-0 flex-1 flex-col gap-2.5 overflow-auto pr-0.5" bind:this={list}>
      {#if chat.messages.length === 0}
        <p class="text-sm text-ink-soft">Ask for a new checklist or a change to “{app.doc.title || 'this checklist'}”. Changes appear live and each answer can be undone.</p>
        <div class="flex flex-col gap-1.5">
          {#each suggestions as s (s)}
            <button class="menu-item border-ink/30 bg-surface text-sm font-medium" type="button" onclick={() => (input = s)}>{s}</button>
          {/each}
        </div>
      {/if}

      {#each chat.messages as m (m.id)}
        {#if m.role === 'user'}
          <div class="self-end rounded-soft-sm border-2 border-ink bg-lilac px-3 py-2 text-sm whitespace-pre-wrap">{m.text}</div>
        {:else}
          <div class="flex flex-col gap-1.5 rounded-soft-sm border-2 border-ink bg-surface px-3 py-2 text-sm">
            {#if m.by}<p class="text-[0.68rem] font-semibold tracking-wide text-muted uppercase">{m.by}</p>{/if}
            {#if m.text}<p class="whitespace-pre-wrap">{m.text}</p>{/if}
            {#if m.pending && !m.text && !m.actions.length}<p class="hint">Thinking…</p>{/if}
            {#if m.actions.length}
              <ul class="m-0 flex flex-col gap-1 p-0">
                {#each m.actions as a, i (i)}<li class="flex list-none items-start gap-1.5 text-xs text-ink-soft"><Icon name="check" size={12} stroke={3} /> {a}</li>{/each}
              </ul>
            {/if}
            {#if m.error}<p class="rounded-soft-sm bg-error-wash px-2 py-1 text-xs">{m.error}</p>{/if}
            {#if m.undo && !m.pending}
              <button class="btn btn-sm self-start" type="button" onclick={() => chat.undo(m)} title={isLast(m) ? 'Undo this answer' : 'Restore the checklist to before this answer'}>
                <Icon name="undo" size={14} /> Undo these changes
              </button>
            {/if}
          </div>
        {/if}
      {/each}
    </div>

    <form class="flex items-end gap-2" onsubmit={submit}>
      <textarea
        bind:this={box}
        bind:value={input}
        class="field max-h-40 min-h-[44px] flex-1 resize-none py-2 text-sm"
        rows="2"
        placeholder="Ask the AI… (Enter to send, Shift+Enter for a new line)"
        aria-label="Message"
        onkeydown={onKeydown}
      ></textarea>
      {#if chat.busy}
        <button class="icon-btn size-11 shadow-brutal-sm" type="button" title="Stop" aria-label="Stop" onclick={() => chat.stop()}><Icon name="stop" size={18} /></button>
      {:else}
        <button class="btn btn-lilac size-11 p-0" type="submit" title="Send" aria-label="Send" disabled={!input.trim()}><Icon name="send" size={18} /></button>
      {/if}
    </form>
    <p class="hint text-[0.7rem]">Your checklist is sent to {chat.info.label} with each message. Check important changes.</p>
  {/if}
</section>
