<!-- Row actions, shown inside a FloatMenu (Edit mode). -->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { PALETTE, type PaletteColor, type Row } from '$core/model/v2/types';
  import { SWATCH_CLASS, type RowAction } from './tableView';

  let {
    row,
    canUp,
    canDown,
    canIndent,
    canOutdent,
    close,
    act,
  }: {
    row: Row;
    canUp: boolean;
    canDown: boolean;
    canIndent: boolean;
    canOutdent: boolean;
    close: () => void;
    act: (what: RowAction) => void;
  } = $props();

  const run = (what: RowAction) => () => {
    close();
    act(what);
  };
  const KINDS = [
    ['task', 'Task'],
    ['section', 'Section'],
    ['note', 'Note'],
  ] as const;
  const color = (c: PaletteColor) => () => (row.color = c);
</script>

<button class="menu-item" type="button" onclick={run('below')}><Icon name="plus" size={16} /> Add row below</button>
{#if row.kind === 'task'}
  <button class="menu-item" type="button" onclick={run('child')}><Icon name="child" size={16} /> Add sub-row</button>
{/if}
<div class="grid grid-cols-2 gap-1">
  <button class="menu-item" type="button" disabled={!canUp} onclick={run('up')}><Icon name="up" size={16} /> Up</button>
  <button class="menu-item" type="button" disabled={!canDown} onclick={run('down')}><Icon name="down" size={16} /> Down</button>
  <button class="menu-item" type="button" disabled={!canIndent} onclick={run('indent')}><Icon name="indent" size={16} /> Indent</button>
  <button class="menu-item" type="button" disabled={!canOutdent} onclick={run('outdent')}><Icon name="outdent" size={16} /> Outdent</button>
</div>

<p class="menu-label">Row type</p>
<div class="segmented flex">
  {#each KINDS as [k, l] (k)}
    <button type="button" class="flex-1 justify-center" aria-pressed={row.kind === k} onclick={run(k)}>{l}</button>
  {/each}
</div>
{#if row.kind === 'task' && row.note === ''}
  <button class="menu-item" type="button" onclick={run('addNote')}><Icon name="note" size={16} /> Add a note</button>
{/if}

<p class="menu-label">Color</p>
<div class="flex flex-wrap gap-1.5 px-1.5 pb-1">
  {#each PALETTE as c (c)}
    <button
      type="button"
      class={['size-7 rounded-full border-2 border-ink', SWATCH_CLASS[c], row.color === c && 'ring-3 ring-lilac']}
      title={c === 'none' ? 'No color' : c}
      aria-label={c === 'none' ? 'No color' : `Color ${c}`}
      aria-pressed={row.color === c}
      onclick={color(c)}
    >{#if c === 'none'}<Icon name="x" size={12} />{/if}</button>
  {/each}
</div>

<button class="menu-item hover:bg-error-wash!" type="button" onclick={run('delete')}><Icon name="trash" size={16} /> Delete row</button>
