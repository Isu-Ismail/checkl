/**
 * When is a row "done"? A task row counts as done when:
 *   - the table has a check column and it is ticked, otherwise
 *   - the table has choice columns and every one of them is answered, otherwise
 *   - the table has a status column and it is set to its last option ("Complete").
 * Tables with none of these have no progress (total 0). Sections and notes never count.
 */
import type { Block, ChecklistBlock, Column, DocV2, Row } from './types';

export interface Progress {
  done: number;
  total: number;
}

export function doneRule(columns: Column[]): ((r: Row) => boolean) | null {
  const check = columns.find((c) => c.kind === 'check');
  if (check) return (r) => r.values[check.id] === true;
  const choices = columns.filter((c) => c.kind === 'choice');
  if (choices.length) return (r) => choices.every((c) => r.values[c.id] !== undefined && r.values[c.id] !== null && r.values[c.id] !== '');
  const status = columns.find((c) => c.kind === 'status' && c.options.length);
  if (status) return (r) => r.values[status.id] === status.options[status.options.length - 1];
  return null;
}

export function tableProgress(table: ChecklistBlock): Progress {
  const rule = doneRule(table.columns);
  const p = { done: 0, total: 0 };
  if (!rule) return p;
  const walk = (rows: Row[]) => {
    for (const r of rows) {
      if (r.kind === 'task') {
        p.total++;
        if (rule(r)) p.done++;
      }
      walk(r.children);
    }
  };
  walk(table.rows);
  return p;
}

export function tablesOf(doc: DocV2): ChecklistBlock[] {
  const out: ChecklistBlock[] = [];
  const visit = (b: Block) => {
    if (b.type === 'checklist') out.push(b);
    if (b.type === 'split') visit(b.main);
  };
  doc.blocks.forEach(visit);
  return out;
}

export function docProgressV2(doc: DocV2): Progress {
  return tablesOf(doc).reduce(
    (acc, t) => {
      const p = tableProgress(t);
      return { done: acc.done + p.done, total: acc.total + p.total };
    },
    { done: 0, total: 0 },
  );
}
