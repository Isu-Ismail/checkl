<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import Toasts from '$core/ui/Toasts.svelte';
  import MoreMenu from '$core/ui/MoreMenu.svelte';
  import type { IconName } from '$core/ui/Icon.svelte';
  import type { Direction, Layout } from '$core/state/ui.svelte';
  import { app } from '$core/state/store.svelte';
  import { ui } from '$core/state/ui.svelte';
  import { effectiveSettings } from '$core/state/settings.svelte';
  import { Editor } from '$features/editor';
  import { Viewer } from '$features/viewer';
  import { LibraryMenu } from '$features/library';
  import { JsonPanel } from '$features/json-panel';
  import { PromptDialog, ImportDialog } from '$features/ai-import';
  import { PdfDialog, PrintView, printDoc } from '$features/export';
  import { ShareDialog, ShareBanner } from '$features/share';
  import { SettingsDialog } from '$features/settings';
  import { HelpDialog } from '$features/help';
  import { ChatPanel, chat } from '$features/ai-chat';
  import { TableEditor, TableJsonPanel } from '$features/table-editor';
  import { hasKeyboard, isTyping } from '$core/ui/keyboard';
  import { settingsAttrs } from '$core/ui/settingsStyle';

  let promptOpen = $state(false);
  let importOpen = $state(false);
  let pdfOpen = $state(false);
  let shareOpen = $state(false);
  let settingsOpen = $state(false);
  let helpOpen = $state(false);
  let headerHeight = $state(64); // the JSON panel sticks right below the header

  const editing = $derived(ui.mode === 'edit');
  /** Table checklists (v2) use their own editor; AI tools, layouts and PDF are list-only for now. */
  const isTable = $derived(app.kind === 'table');
  $effect(() => {
    if (isTable) chat.open = false;
  });

  // JSON panel: a side column at 1280px+ (open/closed is remembered), a drawer below
  // that (closed by default so it never covers the editor on phones and tablets).
  const WIDE = '(min-width: 1280px)';
  let wideScreen = $state(typeof matchMedia !== 'undefined' && matchMedia(WIDE).matches);
  let drawerOpen = $state(false);
  $effect(() => {
    const mq = matchMedia(WIDE);
    const update = () => {
      wideScreen = mq.matches;
      drawerOpen = false;
    };
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  });
  $effect(() => {
    if (!editing) drawerOpen = false;
  });
  // Only one right-hand panel at a time: the AI chat (both modes) wins over the JSON panel.
  const jsonVisible = $derived(editing && !chat.open && (wideScreen ? ui.jsonOpen : drawerOpen));
  function toggleJson() {
    const show = !jsonVisible;
    if (show) chat.open = false;
    if (wideScreen) {
      if (ui.jsonOpen !== show) ui.toggleJson();
    } else drawerOpen = show;
  }
  function toggleChat() {
    chat.open = !chat.open;
    if (chat.open) drawerOpen = false;
  }

  const layouts: { layout: Layout; direction: Direction; icon: IconName; label: string; title: string }[] = [
    { layout: 'scroll', direction: 'vertical', icon: 'rows', label: 'List', title: 'List: all pages in one scroll' },
    { layout: 'pages', direction: 'vertical', icon: 'sheetsV', label: 'Pages, vertical', title: 'Pages, top to bottom (like a PDF)' },
    { layout: 'pages', direction: 'horizontal', icon: 'sheetsH', label: 'Pages, horizontal', title: 'Pages, side by side (scroll sideways)' },
  ];
  const isLayout = (l: (typeof layouts)[number]) =>
    ui.layout === l.layout && (l.layout === 'scroll' || ui.direction === l.direction);
  const openTitle = () => (app.kind === 'table' ? app.table.title : app.doc.title);
  const exportHandlers = {
    onpdf: () => (pdfOpen = true),
    onshare: () => (shareOpen = true),
    onprint: () => printDoc(openTitle()),
  };

  function onGlobalKeydown(e: KeyboardEvent) {
    if (e.key === '?' && hasKeyboard() && !isTyping(e.target)) {
      e.preventDefault();
      helpOpen = true;
      return;
    }
    if (!editing) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable]')) return;
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault();
      app.undo();
    } else if ((key === 'z' && e.shiftKey) || key === 'y') {
      e.preventDefault();
      app.redo();
    }
  }
</script>

<svelte:window onkeydown={onGlobalKeydown} />

<div class="flex min-h-dvh flex-col print:hidden">
  <header class="sticky top-0 z-30 border-b-2 border-ink bg-cream" bind:clientHeight={headerHeight}>
    <!-- One row at every width. Below md the edit tools, and below sm the layout
         switch, move into the "⋯" menu so nothing wraps. -->
    <div class="flex min-h-14 items-center gap-2 px-gutter py-2 sm:min-h-16">
      <a href="./" class="flex flex-none items-center gap-2 text-xl font-bold tracking-tight text-ink no-underline" aria-label="checkl home">
        <span class="grid size-8 place-items-center rounded-soft-sm border-2 border-ink bg-mint shadow-brutal-sm">
          <Icon name="check" size={18} stroke={3} />
        </span>
        <span class="max-lg:hidden">checkl</span>
      </a>

      <LibraryMenu />

      {#if editing}
        <div class="flex items-center gap-2 max-md:hidden" role="toolbar" aria-label="Edit tools">
          <button class="icon-btn" type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!app.canUndo} onclick={() => app.undo()}>
            <Icon name="undo" size={16} />
          </button>
          <button class="icon-btn" type="button" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!app.canRedo} onclick={() => app.redo()}>
            <Icon name="redo" size={16} />
          </button>
          {#if !isTable}
            <button class="btn btn-sm btn-lilac" type="button" title="Make a checklist with AI" onclick={() => (promptOpen = true)}>
              <Icon name="sparkles" size={16} /><span class="max-xl:hidden">AI prompt</span>
            </button>
          {/if}
          <button class="btn btn-sm btn-azure" type="button" title="Import JSON" onclick={() => (importOpen = true)}>
            <Icon name="upload" size={16} /><span class="max-xl:hidden">Import</span>
          </button>
          <button class={['icon-btn', jsonVisible && 'bg-lemon']} type="button" title="JSON panel" aria-label="JSON panel" aria-pressed={jsonVisible} onclick={toggleJson}>
            <Icon name="code" size={16} />
          </button>
        </div>
      {/if}

      <div class="ml-auto flex flex-none items-center gap-2">
        <div class="segmented" role="group" aria-label="Mode">
          <button type="button" aria-label="View mode" title="View" aria-pressed={!editing} onclick={() => ui.setMode('view')}>
            <Icon name="eye" size={16} /><span class="max-md:hidden">View</span>
          </button>
          <button type="button" aria-label="Edit mode" title="Edit" aria-pressed={editing} onclick={() => ui.setMode('edit')}>
            <Icon name="pencil" size={16} /><span class="max-md:hidden">Edit</span>
          </button>
        </div>

        <div class={['segmented max-sm:hidden', isTable && 'hidden']} role="group" aria-label="Page layout">
          {#each layouts as l (l.label)}
            <button type="button" title={l.title} aria-label={l.label} aria-pressed={isLayout(l)} onclick={() => ui.setView(l.layout, l.direction)}>
              <Icon name={l.icon} size={16} />
            </button>
          {/each}
        </div>

        <!-- Shortcuts help: keyboard devices only (hidden on touch screens and phones) -->
        <button
          class="icon-btn size-9 font-bold shadow-brutal-sm max-md:hidden pointer-coarse:hidden"
          type="button"
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
          onclick={() => (helpOpen = true)}
        >
          ?
        </button>
        <button
          class={['btn btn-lilac h-9 px-2.5 max-sm:hidden', chat.open && 'btn-lemon', isTable && 'hidden']}
          type="button"
          title="AI chat (uses your own Gemini key)"
          aria-label="AI chat"
          aria-pressed={chat.open}
          onclick={toggleChat}
        >
          <Icon name="sparkles" size={16} /><span class="max-xl:hidden">AI chat</span>
        </button>
        <button class="icon-btn size-9 shadow-brutal-sm" type="button" title="Settings" aria-label="Settings" onclick={() => (settingsOpen = true)}>
          <Icon name="gear" size={18} />
        </button>

        <MoreMenu class={editing ? 'md:hidden' : 'sm:hidden'}>
          {#snippet children(close)}
            {#if editing}
              <p class="menu-label">Edit</p>
              <div class="flex gap-1">
                <button class="menu-item" type="button" disabled={!app.canUndo} onclick={() => app.undo()}><Icon name="undo" size={16} /> Undo</button>
                <button class="menu-item" type="button" disabled={!app.canRedo} onclick={() => app.redo()}><Icon name="redo" size={16} /> Redo</button>
              </div>
              {#if !isTable}
                <button class="menu-item" type="button" onclick={() => { close(); promptOpen = true; }}><Icon name="sparkles" size={16} /> AI prompt</button>
              {/if}
              <button class="menu-item" type="button" onclick={() => { close(); importOpen = true; }}><Icon name="upload" size={16} /> Import JSON</button>
              <button class="menu-item" type="button" aria-pressed={jsonVisible} onclick={() => { close(); toggleJson(); }}><Icon name="code" size={16} /> JSON panel</button>
            {/if}
            <div class={['contents sm:hidden', isTable && 'hidden!']}>
              <button class="menu-item" type="button" aria-pressed={chat.open} onclick={() => { close(); toggleChat(); }}><Icon name="sparkles" size={16} /> AI chat</button>
              <p class="menu-label">Layout</p>
              {#each layouts as l (l.label)}
                <button class="menu-item" type="button" aria-pressed={isLayout(l)} onclick={() => { ui.setView(l.layout, l.direction); close(); }}>
                  <Icon name={l.icon} size={16} /> {l.label}
                </button>
              {/each}
            </div>
          {/snippet}
        </MoreMenu>
      </div>
    </div>
  </header>

  <div class="flex flex-1" style:--header-h={`${headerHeight}px`}>
    <main
      class="flex min-w-0 flex-1 flex-col gap-4 px-gutter py-4 sm:py-6 2xl:py-8"
      {...settingsAttrs(effectiveSettings())}
    >
      <ShareBanner />
      {#if isTable}
        <TableEditor editable={editing} onpdf={exportHandlers.onpdf} onprint={exportHandlers.onprint} />
      {:else if editing}
        <Editor {...exportHandlers} />
      {:else}
        <Viewer {...exportHandlers} />
      {/if}

      <footer class="mx-auto mt-auto w-full max-w-read pt-6 text-center text-xs text-muted">
        checkl · Your checklists stay in this browser. No account, no server.
      </footer>
    </main>

    {#if chat.open}
      {#if !wideScreen}
        <button class="fixed inset-0 z-30 bg-ink/40" type="button" aria-label="Close AI chat" onclick={toggleChat}></button>
      {/if}
      <aside
        class={[
          'flex-none border-ink bg-cream p-4',
          wideScreen
            ? 'sticky top-(--header-h) h-[calc(100dvh-var(--header-h))] w-[400px] border-l-2 2xl:w-[460px]'
            : 'fixed top-0 right-0 bottom-0 z-40 w-[min(460px,100vw)] border-l-2 shadow-brutal-lg',
        ]}
        aria-label="AI chat"
      >
        <ChatPanel onclose={toggleChat} onprompt={() => (promptOpen = true)} />
      </aside>
    {:else if jsonVisible}
      {#if !wideScreen}
        <button class="fixed inset-0 z-30 bg-ink/40" type="button" aria-label="Close JSON panel" onclick={toggleJson}></button>
      {/if}
      <aside
        class={[
          'flex-none border-ink bg-cream p-4',
          wideScreen
            ? 'sticky top-(--header-h) h-[calc(100dvh-var(--header-h))] w-[400px] border-l-2 2xl:w-[480px]'
            : 'fixed top-0 right-0 bottom-0 z-40 w-[min(440px,100vw)] border-l-2 shadow-brutal-lg',
        ]}
        aria-label="JSON panel"
      >
        {#if isTable}
          <TableJsonPanel oncollapse={toggleJson} />
        {:else}
          <JsonPanel oncollapse={toggleJson} />
        {/if}
      </aside>
    {:else if editing && wideScreen}
      <!-- Collapsed: a slim rail with an expand icon -->
      <div class="sticky top-(--header-h) flex h-[calc(100dvh-var(--header-h))] w-12 flex-none justify-center border-l-2 border-ink pt-4">
        <button class="icon-btn size-9 shadow-brutal-sm" type="button" title="Show JSON panel" aria-label="Show JSON panel" onclick={toggleJson}>
          <Icon name="panelOpen" size={18} />
        </button>
      </div>
    {/if}
  </div>
</div>

<PrintView />
<Toasts />

<PromptDialog bind:open={promptOpen} onimport={() => (importOpen = true)} />
<ImportDialog bind:open={importOpen} />
<PdfDialog bind:open={pdfOpen} onprint={() => printDoc(openTitle())} />
<ShareDialog bind:open={shareOpen} />
<SettingsDialog bind:open={settingsOpen} />
<HelpDialog bind:open={helpOpen} />
