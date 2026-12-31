<!-- "My checklists" dropdown in the top bar: search at the top, then the saved list. -->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';

  let open = $state(false);
  let query = $state('');
  let root: HTMLDivElement;

  const currentTitle = $derived(app.mode === 'shared' ? 'Shared checklist' : (app.kind === 'table' ? app.table.title : app.doc.title) || 'Untitled');

  const entries = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...app.library].sort((a, b) => b.updatedAt - a.updatedAt);
    return q ? sorted.filter((e) => (e.title || 'untitled').toLowerCase().includes(q)) : sorted;
  });

  const isActive = (id: string) => app.mode === 'local' && id === app.currentId;

  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  function ago(ts: number): string {
    let value = (ts - Date.now()) / 1000;
    const steps: [Intl.RelativeTimeFormatUnit, number][] = [
      ['second', 60],
      ['minute', 60],
      ['hour', 24],
      ['day', 30],
      ['month', 12],
    ];
    for (const [unit, size] of steps) {
      if (Math.abs(value) < size) return rtf.format(Math.round(value), unit);
      value /= size;
    }
    return rtf.format(Math.round(value), 'year');
  }

  function close() {
    open = false;
    query = '';
  }

  function pick(id: string) {
    app.open(id);
    close();
  }

  function onWindowClick(e: MouseEvent) {
    if (open && !root.contains(e.target as Node)) close();
  }

  function onWindowKeydown(e: KeyboardEvent) {
    if (open && e.key === 'Escape') close();
  }

  /** Attachment: focus the search box when the menu opens. */
  const autofocus = (node: HTMLInputElement) => node.focus();
</script>

<svelte:window onclick={onWindowClick} onkeydown={onWindowKeydown} />

<div class="relative min-w-0 flex-1 sm:flex-none" bind:this={root}>
  <button
    class="btn w-full justify-start max-sm:px-2.5 sm:w-auto sm:max-w-[280px]"
    type="button"
    aria-haspopup="true"
    aria-expanded={open}
    onclick={() => (open ? close() : (open = true))}
  >
    <span class="flex-none"><Icon name={app.kind === 'table' ? 'table' : 'book'} size={16} /></span>
    <span class="min-w-0 flex-1 truncate text-left">{currentTitle}</span>
    <span class="flex-none"><Icon name="chevronDown" size={16} /></span>
  </button>

  {#if open}
    <div class="popover left-0 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2.5 p-3">
      <div class="relative">
        <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"><Icon name="search" size={16} /></span>
        <input class="field py-2 pl-9 text-sm" type="search" placeholder="Search my checklists…" aria-label="Search checklists" bind:value={query} {@attach autofocus} />
      </div>

      <ul class="m-0 flex max-h-[min(55dvh,420px)] flex-col gap-1.5 overflow-auto p-0 pr-0.5">
        {#each entries as entry (entry.id)}
          <li
            class={[
              'group flex list-none items-center gap-1 rounded-soft-sm border-2 pr-1.5 transition-colors',
              isActive(entry.id) ? 'border-ink bg-lemon' : 'border-transparent hover:border-ink hover:bg-surface-2',
            ]}
          >
            <button class="min-w-0 flex-1 px-3 py-2 text-left" type="button" aria-current={isActive(entry.id) ? 'page' : undefined} onclick={() => pick(entry.id)}>
              <span class="flex items-center gap-1.5 text-sm font-semibold">
                {#if entry.kind === 'table'}<span class="flex-none text-ink-soft" title="Table checklist"><Icon name="table" size={13} /></span>{/if}
                <span class="truncate">{entry.title || 'Untitled'}</span>
              </span>
              <span class="block text-xs text-muted">{ago(entry.updatedAt)}</span>
            </button>
            <div class="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100">
              <button class="icon-btn" type="button" title="Duplicate" aria-label={`Duplicate ${entry.title}`} onclick={() => app.duplicate(entry.id)}>
                <Icon name="duplicate" size={14} />
              </button>
              <button class="icon-btn icon-btn-danger" type="button" title="Delete" aria-label={`Delete ${entry.title}`} onclick={() => app.deleteEntry(entry.id)}>
                <Icon name="trash" size={14} />
              </button>
            </div>
          </li>
        {:else}
          <li class="hint list-none px-1 py-2">{query ? 'No matches.' : 'No checklists yet.'}</li>
        {/each}
      </ul>

      <div class="flex items-center justify-between gap-2 border-t-2 border-ink pt-2.5">
        <p class="hint text-xs">{app.storageOk ? 'Saved only in this browser.' : 'Saving is blocked here.'}</p>
        <div class="flex flex-none gap-1.5">
          <button
            class="btn btn-sm btn-mint"
            type="button"
            title="New list checklist"
            onclick={() => {
              app.newChecklist();
              close();
            }}
          >
            <Icon name="plus" size={16} /> List
          </button>
          <button
            class="btn btn-sm btn-azure"
            type="button"
            title="New table checklist (columns like Yes/No/N/A, status, date)"
            onclick={() => {
              app.newTable();
              close();
            }}
          >
            <Icon name="table" size={16} /> Table
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>
