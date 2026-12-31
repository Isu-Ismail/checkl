<!--
  One checklist table (a v2 "checklist" block): typed columns, rows with sub-rows,
  section bands and notes.
  - Edit mode: column headers are editable (name, type, options, width, order), rows have
    a menu, and the main text is editable.
  - View mode: the structure is fixed, but cells can still be filled in (ticks, choices,
    dates ...), like filling in a printed form.
  Keyboard: one handler on <tbody> (onKey); the key map is tableKeys.ts.
-->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import FloatMenu from '$core/ui/FloatMenu.svelte';
  import Cell from './Cell.svelte';
  import ColumnMenu from './ColumnMenu.svelte';
  import RowMenu from './RowMenu.svelte';
  import { app } from '$core/state/store.svelte';
  import { effectiveSettings } from '$core/state/settings.svelte';
  import * as ops from '$core/model/v2/ops';
  import { createRow } from '$core/model/v2/factory';
  import { doneRule, tableProgress } from '$core/model/v2/progress';
  import { COLUMN_KINDS, MAX_COLUMNS, MAX_ROW_DEPTH, type ChecklistBlock, type ColumnKind, type Numbering, type Row } from '$core/model/v2/types';
  import { COLOR_CLASS, KIND_DEFAULT_LABEL, KIND_LABELS, columnStyle, flattenRows, resolveNumbering, type Line, type RowAction } from './tableView';
  import { tableKeyAction, type Control } from './tableKeys';
  import { newId } from '$core/model/types';

  let { table, editable, onmove, onremove, canUp, canDown }: {
    table: ChecklistBlock;
    editable: boolean;
    onmove: (dir: -1 | 1) => void;
    onremove: () => void;
    canUp: boolean;
    canDown: boolean;
  } = $props();

  const settings = $derived(effectiveSettings());
  const style = $derived(resolveNumbering(table.numbering, settings));
  const allLines = $derived(flattenRows(table.rows, style));
  const isDone = $derived(doneRule(table.columns));
  const lines = $derived(
    !editable && settings.doneStyle === 'hide' && isDone
      ? allLines.filter((l) => !(l.row.kind === 'task' && l.row.children.length === 0 && isDone!(l.row)))
      : allLines,
  );
  const mainCol = $derived(table.columns.find((c) => c.main) ?? table.columns[0]);
  const progress = $derived(tableProgress(table));
  const span = $derived(table.columns.length + (editable ? 1 : 0));
  const rowDone = (r: Row) => r.kind === 'task' && !!isDone?.(r);
  const doneClass = $derived(settings.doneStyle === 'dim' ? 'done-dim' : 'done-strike');

  /** Rows whose note line is open (before any note text is typed). */
  let noteOpen = $state<Record<string, boolean>>({});

  const NUMBERING: [Numbering, string][] = [
    ['inherit', 'Numbers: as in Settings'],
    ['none', 'No numbers'],
    ['1', '1, 2, 3'],
    ['1.1', '1, 1.1, 1.2'],
    ['1a', '1, a, i'],
  ];

  // ---------- row actions ----------

  function focusMain(id: string | undefined) {
    if (id) void app.focusCell(id, mainCol.id);
  }

  function addBelow(row: Row) {
    const fresh = createRow();
    app.actTable(() => ops.addRows(table, [fresh], { afterId: row.id }));
    focusMain(fresh.id);
  }

  function addChild(row: Row) {
    const fresh = createRow();
    if (!app.actTable(() => ops.addRows(table, [fresh], { parentId: row.id }))) return app.toast('Maximum nesting depth reached.');
    focusMain(fresh.id);
  }

  function addAtEnd() {
    const fresh = createRow();
    app.actTable(() => ops.addRows(table, [fresh]));
    focusMain(fresh.id);
  }

  function move(row: Row, dir: 'up' | 'down' | 'indent' | 'outdent') {
    if (app.actTable(() => ops.moveRow(table, row.id, dir))) focusMain(row.id);
  }

  function remove(row: Row) {
    const order = allLines.map((l) => l.row.id);
    const prev = order[order.indexOf(row.id) - 1] ?? order[order.indexOf(row.id) + 1];
    app.actTable(() => ops.removeRow(table, row.id));
    if (row.text || row.children.length) app.toast('Row deleted.', { actionLabel: 'Undo', action: () => app.undo() });
    focusMain(prev);
  }

  function rowAction(line: Line, what: RowAction) {
    const { row } = line;
    switch (what) {
      case 'below':
        return addBelow(row);
      case 'child':
        return addChild(row);
      case 'up':
      case 'down':
      case 'indent':
      case 'outdent':
        return move(row, what);
      case 'task':
      case 'section':
      case 'note':
        app.actTable(() => (row.kind = what));
        return focusMain(row.id);
      case 'addNote':
        noteOpen[row.id] = true;
        return;
      case 'delete':
        return remove(row);
    }
  }

  /** Ctrl+Enter: done / not done, by the table's progress rule (checkbox, else status, else first choice). */
  function markDone(row: Row) {
    if (row.kind !== 'task') return;
    const check = table.columns.find((c) => c.kind === 'check');
    const status = table.columns.find((c) => c.kind === 'status' && c.options.length);
    const choice = table.columns.find((c) => c.kind === 'choice' && c.options.length);
    app.actTable(() => {
      if (check) ops.setCell(table, row.id, check.id, row.values[check.id] === true ? null : true);
      else if (status) {
        const last = status.options[status.options.length - 1];
        ops.setCell(table, row.id, status.id, row.values[status.id] === last ? status.options[0] : last);
      } else if (choice) {
        const i = choice.options.indexOf(String(row.values[choice.id] ?? ''));
        ops.setCell(table, row.id, choice.id, i === choice.options.length - 1 ? null : choice.options[i + 1]);
      }
    });
  }

  function addAbove(row: Row, colId: string) {
    const fresh = createRow();
    app.actTable(() => {
      const loc = ops.locateRow(table, row.id);
      loc?.siblings.splice(loc.index, 0, fresh);
    });
    void app.focusCell(fresh.id, colId);
  }

  function cloneRow(r: Row): Row {
    return { ...r, id: newId(), values: { ...r.values }, children: r.children.map(cloneRow) };
  }

  function duplicate(row: Row, colId: string) {
    const copy = cloneRow($state.snapshot(row) as Row);
    if (!app.actTable(() => ops.addRows(table, [copy], { afterId: row.id }))) return;
    void app.focusCell(copy.id, colId);
  }

  function setKind(row: Row, kind: Row['kind']) {
    app.actTable(() => (row.kind = kind));
    focusMain(row.id);
  }

  function controlOf(el: HTMLElement): Control {
    if (el instanceof HTMLSelectElement) return 'select';
    if (el instanceof HTMLButtonElement) return 'button';
    if (el instanceof HTMLInputElement) {
      if (el.type === 'checkbox') return 'check';
      if (el.type === 'number') return 'number';
      if (el.type === 'date') return 'date';
    }
    return 'text';
  }

  /** Focus the cell of `colId` in the first focusable line from `start`, stepping by `step`. */
  function focusLine(start: number, step: 1 | -1, colId: string): boolean {
    for (let i = start; i >= 0 && i < lines.length; i += step) {
      const r = lines[i].row;
      const el = document.querySelector<HTMLElement>(`[data-cell="${CSS.escape(`${r.id}:${r.kind === 'task' ? colId : mainCol.id}`)}"]`);
      if (el) {
        el.focus();
        return true;
      }
    }
    return false;
  }

  /** One key handler for every cell (see tableKeys.ts for the map). */
  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    const cell = el.dataset?.cell;
    if (!cell) return;
    const [rowId, colId] = cell.split(':');
    const at = lines.findIndex((l) => l.row.id === rowId);
    if (at === -1) return;
    const { row } = lines[at];
    const input = el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'number') ? el : null;
    const caret = input && input.type === 'text' ? input.selectionStart ?? 0 : null;
    const action = tableKeyAction(
      { key: e.key, code: e.code, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey },
      {
        editable,
        main: colId === mainCol.id,
        rowKind: row.kind,
        control: controlOf(el),
        caretAtStart: input ? caret === null || (caret === 0 && input.selectionEnd === 0) : true,
        caretAtEnd: input ? caret === null || (caret === input.value.length && input.selectionEnd === input.value.length) : true,
        emptyLeaf: row.text === '' && row.children.length === 0,
      },
    );
    if (!action) return;
    e.preventDefault();
    switch (action) {
      case 'markDone':
        return markDone(row);
      case 'addAbove':
        return addAbove(row, colId);
      case 'addBelow':
        return addBelow(row);
      case 'addChild':
        return addChild(row);
      case 'indent':
      case 'outdent':
        if (app.actTable(() => ops.moveRow(table, row.id, action))) void app.focusCell(row.id, colId);
        return;
      case 'moveUp':
      case 'moveDown':
        if (app.actTable(() => ops.moveRow(table, row.id, action === 'moveUp' ? 'up' : 'down'))) void app.focusCell(row.id, colId);
        return;
      case 'duplicate':
        return duplicate(row, colId);
      case 'delete':
        return remove(row);
      case 'kindTask':
        return setKind(row, 'task');
      case 'kindSection':
        return setKind(row, 'section');
      case 'kindNote':
        return setKind(row, 'note');
      case 'navUp':
        focusLine(at - 1, -1, colId);
        return;
      case 'navDown':
        focusLine(at + 1, 1, colId);
        return;
      case 'navFirst':
        focusLine(0, 1, colId);
        return;
      case 'navLast':
        focusLine(lines.length - 1, -1, colId);
        return;
      case 'navLeft':
      case 'navRight': {
        const cells = [...(el.closest('tr')?.querySelectorAll<HTMLElement>('[data-cell]') ?? [])];
        cells[cells.indexOf(el) + (action === 'navLeft' ? -1 : 1)]?.focus();
        return;
      }
      case 'blur':
        el.blur();
        return;
    }
  }

  function addColumn(kind: ColumnKind) {
    const col = app.actTable(() => ops.addColumn(table, { kind, label: KIND_DEFAULT_LABEL[kind] }));
    if (!col) app.toast(`A table can have at most ${MAX_COLUMNS} columns.`);
  }

  const depthPad = (depth: number) => `padding-left:${(depth - 1) * 1.4 + 0.5}rem`;

  /** Attachment: grow a note textarea with its text. */
  function autosize(node: HTMLTextAreaElement) {
    const fit = () => {
      node.style.height = 'auto';
      node.style.height = `${node.scrollHeight}px`;
    };
    fit();
    node.addEventListener('input', fit);
    return () => node.removeEventListener('input', fit);
  }
</script>

<section class="card flex flex-col gap-0 overflow-hidden" aria-label="Checklist table">
  <!-- table toolbar -->
  <div class="flex flex-wrap items-center gap-2 border-b-2 border-ink bg-surface-2 px-3 py-2">
    <span class="flex items-center gap-1.5 text-sm font-bold"><Icon name="table" size={16} /> Table</span>
    {#if progress.total > 0}
      <span class="chip" title={`${progress.done} of ${progress.total} rows done`}>{progress.done}/{progress.total}</span>
    {/if}
    {#if editable}
      <div class="ml-auto flex items-center gap-1.5">
        <select class="field w-auto py-1 text-xs" aria-label="Row numbers" value={table.numbering} onchange={(e) => app.actTable(() => (table.numbering = e.currentTarget.value as Numbering))}>
          {#each NUMBERING as [v, l] (v)}<option value={v}>{l}</option>{/each}
        </select>
        <button class="icon-btn" type="button" title="Move table up" aria-label="Move table up" disabled={!canUp} onclick={() => onmove(-1)}><Icon name="up" size={14} /></button>
        <button class="icon-btn" type="button" title="Move table down" aria-label="Move table down" disabled={!canDown} onclick={() => onmove(1)}><Icon name="down" size={14} /></button>
        <button class="icon-btn icon-btn-danger" type="button" title="Delete table" aria-label="Delete table" onclick={onremove}><Icon name="trash" size={14} /></button>
      </div>
    {/if}
  </div>

  <div class="overflow-x-auto">
    <table class="grid-table">
      <colgroup>
        {#each table.columns as col (col.id)}<col style={columnStyle(col)} />{/each}
        {#if editable}<col style="width:2.75rem" />{/if}
      </colgroup>
      <thead>
        <tr>
          {#each table.columns as col (col.id)}
            <th scope="col" class={col.kind === 'check' ? 'text-center' : ''}>
              {#if editable}
                <div class="flex items-center gap-1">
                  <input class="inline-edit min-w-0 flex-1 px-1 py-0.5 font-bold" type="text" bind:value={col.label} placeholder={col.main ? 'Task' : 'Column'} aria-label="Column name" />
                  <FloatMenu label={`Column settings: ${col.label || 'column'}`} icon="chevronDown" width={260} triggerClass="icon-btn size-6">
                    {#snippet children(close)}<ColumnMenu {table} {col} {close} />{/snippet}
                  </FloatMenu>
                </div>
              {:else}
                {col.label}
              {/if}
            </th>
          {/each}
          {#if editable}
            <th class="text-center">
              {#if table.columns.length < MAX_COLUMNS}
                <FloatMenu label="Add column" icon="plus" width={220} triggerClass="icon-btn size-7">
                  {#snippet children(close)}
                    <p class="menu-label">Add a column</p>
                    {#each COLUMN_KINDS as k (k)}
                      <button class="menu-item min-h-9" type="button" onclick={() => { close(); addColumn(k); }}>{KIND_LABELS[k]}</button>
                    {/each}
                  {/snippet}
                </FloatMenu>
              {/if}
            </th>
          {/if}
        </tr>
      </thead>

      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <tbody onkeydown={onKey}>
        {#each lines as line (line.row.id)}
          <tr class={COLOR_CLASS[line.row.color]}>
            {#if line.row.kind === 'task'}
              {#each table.columns as col (col.id)}
                <td class={col.kind === 'check' ? 'text-center' : ''} style={col.main ? depthPad(line.depth) : undefined}>
                  {#if col.main}
                    <div class="flex items-start gap-1.5">
                      {#if line.step}<span class="step-no pt-1">{line.step}</span>{/if}
                      <div class="min-w-0 flex-1">
                        {#if editable}
                          <input
                            class={['cell-input', rowDone(line.row) && doneClass]}
                            type="text"
                            bind:value={line.row.text}
                            placeholder="New row"
                            aria-label="Row text"
                            data-cell={`${line.row.id}:${col.id}`}
                          />
                        {:else}
                          <span class={['block px-1 py-0.5 break-words', rowDone(line.row) && doneClass]}>{line.row.text}</span>
                        {/if}
                        {#if editable && (line.row.note !== '' || noteOpen[line.row.id])}
                          <textarea
                            class="cell-input resize-none overflow-hidden text-[0.85em] text-ink-soft"
                            rows="1"
                            bind:value={line.row.note}
                            placeholder="Note"
                            aria-label="Row note"
                            onblur={() => (noteOpen[line.row.id] = false)}
                            {@attach autosize}
                          ></textarea>
                        {:else if line.row.note}
                          <p class="px-1 text-[0.85em] text-ink-soft">{line.row.note}</p>
                        {/if}
                      </div>
                    </div>
                  {:else}
                    <Cell {table} row={line.row} {col} />
                  {/if}
                </td>
              {/each}
            {:else}
              <td colspan={table.columns.length} style={depthPad(line.depth)}>
                {#if editable}
                  <input
                    class={['cell-input', line.row.kind === 'section' ? 'font-bold' : 'text-[0.9em] text-ink-soft italic']}
                    type="text"
                    bind:value={line.row.text}
                    placeholder={line.row.kind === 'section' ? 'Section title' : 'Note'}
                    aria-label={line.row.kind === 'section' ? 'Section title' : 'Note'}
                    data-cell={`${line.row.id}:${mainCol.id}`}
                  />
                {:else}
                  <span class={['block px-1 py-0.5', line.row.kind === 'section' ? 'font-bold' : 'text-[0.9em] text-ink-soft italic']}>{line.row.text}</span>
                {/if}
              </td>
            {/if}
            {#if editable}
              <td class="text-center">
                <FloatMenu label={`Row actions: ${line.row.text || 'empty row'}`} width={250}>
                  {#snippet children(close)}
                    <RowMenu
                      row={line.row}
                      {close}
                      canUp={line.index > 0}
                      canDown={line.index < line.siblingCount - 1}
                      canIndent={line.index > 0 && line.depth < MAX_ROW_DEPTH}
                      canOutdent={line.depth > 1}
                      act={(what) => rowAction(line, what)}
                    />
                  {/snippet}
                </FloatMenu>
              </td>
            {/if}
          </tr>
        {:else}
          <tr><td colspan={span} class="hint py-4 text-center">{editable ? 'No rows yet.' : 'This table is empty.'}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  {#if editable}
    <div class="border-t-2 border-ink px-3 py-2">
      <button class="btn btn-sm btn-ghost" type="button" onclick={addAtEnd}><Icon name="plus" size={15} /> Add row</button>
    </div>
  {/if}
</section>
