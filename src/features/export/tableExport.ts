/**
 * What a table checklist (format v2) looks like on paper, as plain data. Both the table
 * PDF (tablePdf.ts) and the print view (TablePaper.svelte) draw from this, so they show
 * the same rows, numbers, answers and widths.
 *
 * Rules:
 * - Columns marked `hiddenInPdf` are left out.
 * - Settings -> Boxes = "Blank boxes" gives a blank form: every answer cell is empty
 *   (row text, sections and notes stay).
 * - Finished rows (progress rule of the table) are struck through or faded; "Hide" drops
 *   finished rows that have no sub-rows (only when answers are shown).
 */
import type { Block, ChecklistBlock, Column, DocV2, Row } from '$core/model/v2/types';
import { doneRule } from '$core/model/v2/progress';
import { flattenRows, resolveNumbering } from '$core/model/v2/lines';
import type { Settings } from '$core/state/ui.svelte';

export type PaperCell =
  | { type: 'main'; text: string; note: string; step: string; depth: number }
  | { type: 'check'; checked: boolean; round: boolean }
  | { type: 'choices'; options: string[]; selected: string | null; round: boolean }
  | { type: 'text'; text: string; align: 'left' | 'right' };

export interface PaperLine {
  id: string;
  kind: Row['kind'];
  depth: number;
  /** task rows: one cell per visible column; section/note rows: none (they span the table) */
  cells: PaperCell[];
  text: string;
  done: boolean;
}

export interface PaperColumn {
  id: string;
  label: string;
  kind: Column['kind'];
  main: boolean;
  /** % of the table, 0 = automatic */
  width: number;
  center: boolean;
}

export interface PaperTable {
  id: string;
  columns: PaperColumn[];
  lines: PaperLine[];
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** ISO date -> a short local date ("12 Mar 2027"); anything else unchanged. */
export function formatDate(v: string): string {
  const m = DATE.exec(v);
  if (!m) return v;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function cellFor(col: Column, row: Row, blank: boolean, round: boolean): PaperCell {
  const v = blank ? undefined : row.values[col.id];
  switch (col.kind) {
    case 'check':
      return { type: 'check', checked: v === true, round };
    case 'choice':
      if (col.style !== 'dropdown') return { type: 'choices', options: col.options, selected: typeof v === 'string' ? v : null, round: col.style === 'circles' };
      return { type: 'text', text: typeof v === 'string' ? v : '', align: 'left' };
    case 'date':
      return { type: 'text', text: typeof v === 'string' ? formatDate(v) : '', align: 'left' };
    case 'number':
      return { type: 'text', text: v === undefined || v === null ? '' : String(v), align: 'right' };
    default:
      return { type: 'text', text: v === undefined || v === null ? '' : String(v), align: 'left' };
  }
}

export function paperTable(table: ChecklistBlock, s: Settings): PaperTable {
  const columns = table.columns.filter((c) => c.main || !c.hiddenInPdf);
  const blank = s.exportTicks === 'blank';
  const rule = doneRule(table.columns);
  const round = s.checkShape === 'round';
  const out: PaperLine[] = [];

  for (const line of flattenRows(table.rows, resolveNumbering(table.numbering, s))) {
    const { row } = line;
    const done = !blank && row.kind === 'task' && !!rule?.(row);
    if (done && s.doneStyle === 'hide' && row.children.length === 0) continue;
    const cells =
      row.kind === 'task'
        ? columns.map((c) =>
            c.main ? ({ type: 'main', text: row.text, note: row.note, step: line.step, depth: line.depth } as PaperCell) : cellFor(c, row, blank, round),
          )
        : [];
    out.push({ id: row.id, kind: row.kind, depth: line.depth, cells, text: row.text, done });
  }

  return {
    id: table.id,
    columns: columns.map((c) => ({ id: c.id, label: c.label, kind: c.kind, main: c.main, width: c.width, center: c.kind === 'check' })),
    lines: out,
  };
}

/** Blocks in paper order, with split blocks unwrapped (aside, then main) for now. */
export function paperBlocks(doc: DocV2): Block[] {
  return doc.blocks.flatMap((b) => (b.type === 'split' ? [b.aside, b.main] : [b]));
}

/** Every text in a v2 doc (for the "can Helvetica draw this?" check). */
export function docTexts(doc: DocV2): string[] {
  const out = [doc.title, doc.description];
  const rows = (list: Row[]) => {
    for (const r of list) {
      out.push(r.text, r.note, ...Object.values(r.values).filter((v): v is string => typeof v === 'string'));
      rows(r.children);
    }
  };
  for (const hf of [doc.header, doc.footer])
    for (const part of [...hf.left, ...hf.center, ...hf.right]) {
      if (part.type === 'text') out.push(part.text);
      if (part.type === 'field') out.push(part.label);
    }
  for (const b of paperBlocks(doc)) {
    if (b.type === 'text') out.push(b.text);
    if (b.type === 'fields') b.fields.forEach((f) => out.push(f.label, f.value));
    if (b.type === 'signature') out.push(...b.labels);
    if (b.type === 'checklist') {
      b.columns.forEach((c) => out.push(c.label, ...c.options));
      rows(b.rows);
    }
  }
  return out;
}
