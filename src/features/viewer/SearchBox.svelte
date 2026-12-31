<!--
  Search inside the open checklist (View mode). The text index is cached per doc
  content (core/model/search.ts → getIndex), so typing only scores cached entries.
  Picking a result scrolls to the item and highlights it.
  Keys: "/" focuses the box, Up/Down pick a result, Enter jumps, Esc closes.
-->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { getIndex, search, tokenize, type SearchResult } from '$core/model/search';
  import { jump } from './jump.svelte';
  import { nav } from './keyboardNav.svelte';

  let query = $state('');
  let open = $state(false);
  let active = $state(0);
  let input: HTMLInputElement;
  let root: HTMLDivElement;

  const index = $derived(getIndex(app.doc));
  const results = $derived(query.trim() ? search(index, query, 30) : []);

  $effect(() => {
    void results;
    active = 0;
  });

  function go(result: SearchResult | undefined) {
    if (!result) return;
    open = false;
    input.blur();
    const id = result.entry.id;
    // Highlight and scroll, then make it the keyboard selection so Space / Enter tick it,
    // arrows continue from it and E edits it.
    void jump.to(id).then(() => nav.selectId(id));
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      open = true;
      active = Math.min(active + 1, results.length - 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      active = Math.max(active - 1, 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(results[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      resetAll();
    }
  }

  /** Esc: empty and leave the search box, and clear every selection (ticks are kept). */
  function resetAll() {
    query = '';
    open = false;
    input.blur();
    nav.clear();
    jump.clear();
  }

  function onWindowKeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    if (e.key === '/' && !target?.closest('input, textarea, [contenteditable], dialog')) {
      e.preventDefault();
      input.focus();
    } else if (e.key === 'Escape' && !target?.closest('dialog') && target !== input) {
      resetAll();
    }
  }

  function onWindowClick(e: MouseEvent) {
    if (open && !root.contains(e.target as Node)) open = false;
  }

  /** Split text into plain and highlighted parts for the literal query words. */
  function parts(text: string): { t: string; hit: boolean }[] {
    const terms = tokenize(query).filter((t) => t.length > 0);
    if (!terms.length || !text) return [{ t: text, hit: false }];
    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    return text
      .split(re)
      .filter(Boolean)
      .map((t) => ({ t, hit: terms.includes(t.toLowerCase()) }));
  }

  /** Scroll the keyboard-selected row into view inside the list. */
  function keepVisible(node: HTMLElement, isActive: boolean) {
    if (isActive) node.scrollIntoView({ block: 'nearest' });
  }
</script>

<svelte:window onkeydown={onWindowKeydown} onclick={onWindowClick} />

<div class="relative" bind:this={root}>
  <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"><Icon name="search" size={16} /></span>
  <input
    bind:this={input}
    bind:value={query}
    class="field py-2 pr-12 pl-10 text-sm"
    type="search"
    placeholder="Search this checklist…"
    aria-label="Search this checklist"
    role="combobox"
    aria-expanded={open && results.length > 0}
    aria-controls="search-results"
    aria-autocomplete="list"
    autocomplete="off"
    oninput={() => (open = true)}
    onfocus={() => (open = true)}
    onkeydown={onKeydown}
  />
  <kbd class="chip absolute top-1/2 right-3 -translate-y-1/2 font-mono text-muted max-sm:hidden">/</kbd>

  {#if open && query.trim()}
    <div class="popover right-0 left-0 overflow-hidden">
      {#if results.length === 0}
        <p class="hint px-4 py-3">No matches for “{query}”.</p>
      {:else}
        <ul id="search-results" class="m-0 max-h-[min(60dvh,440px)] overflow-auto p-1.5" role="listbox" aria-label="Search results">
          {#each results as result, i (result.entry.id)}
            <li role="option" aria-selected={i === active} class="list-none" {@attach (node) => keepVisible(node, i === active)}>
              <button
                type="button"
                class={['flex w-full flex-col gap-1 rounded-soft-sm border-2 px-3 py-2 text-left', i === active ? 'border-ink bg-lemon-wash' : 'border-transparent hover:bg-surface-2']}
                onmouseenter={() => (active = i)}
                onclick={() => go(result)}
              >
                <span class="flex flex-wrap items-center gap-1.5">
                  <span class={['chip', result.entry.kind === 'heading' ? 'bg-lemon' : 'bg-azure']}>{result.entry.location}</span>
                  {#if result.entry.partTitle && result.entry.kind === 'task'}<span class="truncate text-xs text-muted">{result.entry.partTitle}</span>{/if}
                  {#if !result.exact}<span class="chip bg-lilac">similar</span>{/if}
                </span>
                <span class={['text-sm', result.entry.kind === 'heading' && 'font-bold']}>
                  {#each parts(result.entry.text) as part, k (k)}{#if part.hit}<mark class="rounded-sm bg-lemon px-0.5 text-ink">{part.t}</mark>{:else}{part.t}{/if}{/each}
                </span>
                {#if result.entry.note}
                  <span class="truncate text-xs text-ink-soft">
                    {#each parts(result.entry.note) as part, k (k)}{#if part.hit}<mark class="rounded-sm bg-lemon px-0.5 text-ink">{part.t}</mark>{:else}{part.t}{/if}{/each}
                  </span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
        <p class="hint border-t-2 border-ink px-4 py-1.5 text-xs">{results.length} result{results.length === 1 ? '' : 's'} · ↑↓ to pick · Enter to jump</p>
      {/if}
    </div>
  {/if}
</div>
