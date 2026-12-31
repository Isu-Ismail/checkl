<!-- Column settings, shown inside a FloatMenu: type, options, look, width, move, delete. -->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import * as ops from '$core/model/v2/ops';
  import { COLUMN_KINDS, type ChecklistBlock, type Column, type ColumnKind } from '$core/model/v2/types';
  import { KIND_LABELS, KINDS_WITH_OPTIONS } from './tableView';

  let { table, col, close }: { table: ChecklistBlock; col: Column; close: () => void } = $props();

  const index = $derived(table.columns.findIndex((c) => c.id === col.id));
  const WIDTHS = [0, 8, 10, 15, 20, 25, 30, 40, 50, 60];
  const MAX_OPTIONS = 12;

  function setKind(kind: ColumnKind) {
    app.actTable(() => ops.editColumn(table, col.id, { kind, style: kind === 'choice' ? 'boxes' : 'dropdown' }));
  }

  function setOptions(text: string) {
    const options = [...new Set(text.split('\n').map((s) => s.trim()).filter(Boolean))].slice(0, MAX_OPTIONS);
    if (options.length === 0 || options.join('\n') === col.options.join('\n')) return;
    app.actTable(() => ops.editColumn(table, col.id, { options }));
  }

  function move(dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= table.columns.length) return;
    app.actTable(() => {
      const [c] = table.columns.splice(index, 1);
      table.columns.splice(to, 0, c);
    });
  }

  function remove() {
    const label = col.label || 'Column';
    app.actTable(() => ops.removeColumn(table, col.id));
    close();
    app.toast(`Deleted the "${label}" column.`, { actionLabel: 'Undo', action: () => app.undo() });
  }
</script>

<p class="menu-label">Column</p>
<div class="flex flex-col gap-2 px-1.5 pb-1">
  <label class="text-xs font-semibold">
    Name
    <input class="field mt-1 py-1.5 text-sm" type="text" bind:value={col.label} placeholder="Column name" />
  </label>

  {#if col.main}
    <p class="hint text-xs">This is the main text column. Every row's text lives here, so it can't change type or be deleted.</p>
  {:else}
    <label class="text-xs font-semibold">
      Type
      <select class="field mt-1 py-1.5 text-sm" value={col.kind} onchange={(e) => setKind(e.currentTarget.value as ColumnKind)}>
        {#each COLUMN_KINDS as k (k)}<option value={k}>{KIND_LABELS[k]}</option>{/each}
      </select>
    </label>

    {#if KINDS_WITH_OPTIONS.includes(col.kind)}
      <label class="text-xs font-semibold">
        Options, one per line
        <textarea class="field mt-1 min-h-0 py-1.5 text-sm" rows={Math.min(6, col.options.length + 1)} value={col.options.join('\n')} onchange={(e) => setOptions(e.currentTarget.value)}></textarea>
      </label>
      {#if col.kind === 'status'}<p class="hint text-xs">The last option counts as done.</p>{/if}
    {/if}

    {#if col.kind === 'choice'}
      <div class="text-xs font-semibold">
        Look
        <div class="segmented mt-1 flex">
          {#each [['boxes', 'Boxes'], ['circles', 'Circles'], ['dropdown', 'List']] as [v, l] (v)}
            <button type="button" aria-pressed={col.style === v} onclick={() => app.actTable(() => ops.editColumn(table, col.id, { style: v as Column['style'] }))}>{l}</button>
          {/each}
        </div>
      </div>
    {/if}
  {/if}

  <label class="text-xs font-semibold">
    Width
    <select class="field mt-1 py-1.5 text-sm" value={col.width} onchange={(e) => app.actTable(() => ops.editColumn(table, col.id, { width: Number(e.currentTarget.value) }))}>
      {#each WIDTHS as w (w)}<option value={w}>{w === 0 ? 'Auto' : `${w}% of the table`}</option>{/each}
    </select>
  </label>
</div>

<div class="flex gap-1">
  <button class="menu-item" type="button" disabled={index === 0} onclick={() => move(-1)}><Icon name="chevronLeft" size={16} /> Left</button>
  <button class="menu-item" type="button" disabled={index === table.columns.length - 1} onclick={() => move(1)}><Icon name="chevronRight" size={16} /> Right</button>
</div>
{#if !col.main}
  <button class="menu-item hover:bg-error-wash!" type="button" onclick={remove}><Icon name="trash" size={16} /> Delete column</button>
{/if}
