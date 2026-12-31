<!--
  One non-main cell of a table row, drawn by column kind. Cells can be filled in both
  View and Edit mode (filling the form is not a structural change). Clicks are their own
  undo step; typing is grouped by the normal history pause.
-->
<script lang="ts">
  import { app } from '$core/state/store.svelte';
  import * as ops from '$core/model/v2/ops';
  import type { CellValue, ChecklistBlock, Column, Row } from '$core/model/v2/types';

  let { table, row, col }: { table: ChecklistBlock; row: Row; col: Column } = $props();

  const value = $derived(row.values[col.id]);
  const name = $derived(`${col.label || 'Column'} for ${row.text || 'row'}`);
  const cellKey = $derived(`${row.id}:${col.id}`);

  /** A click: one undo step. */
  function commit(v: CellValue) {
    app.actTable(() => ops.setCell(table, row.id, col.id, v));
  }
  /** Typing: plain mutation, grouped with the next pause. */
  function type(v: string) {
    ops.setCell(table, row.id, col.id, v);
  }
</script>

{#if col.kind === 'check'}
  <label class="check mx-auto flex">
    <input type="checkbox" checked={value === true} aria-label={name} data-cell={cellKey} onchange={(e) => commit(e.currentTarget.checked || null)} />
    <span class="check-box" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="16" height="16">
        <path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
  </label>
{:else if col.kind === 'choice' && col.style !== 'dropdown'}
  <div class={['choice-group', col.style === 'circles' && 'round']} role="group" aria-label={name}>
    {#each col.options as opt (opt)}
      <button type="button" aria-pressed={value === opt} data-cell={cellKey} onclick={() => commit(value === opt ? null : opt)}>{opt}</button>
    {/each}
  </div>
{:else if col.kind === 'choice' || col.kind === 'status' || col.kind === 'priority'}
  <select
    class="cell-input"
    aria-label={name}
    data-cell={cellKey}
    value={typeof value === 'string' ? value : ''}
    onchange={(e) => commit(e.currentTarget.value || null)}
  >
    <option value="">—</option>
    {#each col.options as opt (opt)}<option value={opt}>{opt}</option>{/each}
  </select>
{:else if col.kind === 'date'}
  <input class="cell-input" type="date" aria-label={name} data-cell={cellKey} value={typeof value === 'string' ? value : ''} onchange={(e) => commit(e.currentTarget.value || null)} />
{:else if col.kind === 'number'}
  <input
    class="cell-input text-right tabular-nums"
    type="number"
    inputmode="decimal"
    aria-label={name}
    data-cell={cellKey}
    value={typeof value === 'number' ? value : ''}
    oninput={(e) => type(e.currentTarget.value)}
  />
{:else}
  <input class="cell-input" type="text" aria-label={name} data-cell={cellKey} value={value == null ? '' : String(value)} oninput={(e) => type(e.currentTarget.value)} />
{/if}
