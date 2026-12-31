/**
 * Operations on DocV2 (blocks, columns, rows, cells). Like core/model/tree.ts they
 * mutate in place (the doc is a $state proxy in the app) and return null/false when
 * an operation is not possible. These are what the paper editor and the v2 AI/MCP
 * tools (plans/mcp-tools-v2.md) build on.
 */
import { newId } from '../types';
import { createColumn, createRow } from './factory';
import { MAX_COLUMNS, MAX_ROW_DEPTH, type Block, type CellValue, type ChecklistBlock, type Column, type ColumnKind, type DocV2, type Row } from './types';

// ---------- blocks ----------

export interface BlockLocation {
  block: Block;
  index: number;
  /** set when the block is the main/aside part of a split */
  split?: Extract<Block, { type: 'split' }>;
}

export function findBlock(doc: DocV2, id: string): BlockLocation | null {
  for (let index = 0; index < doc.blocks.length; index++) {
    const b = doc.blocks[index];
    if (b.id === id) return { block: b, index };
    if (b.type === 'split') {
      if (b.main.id === id) return { block: b.main, index, split: b };
      if (b.aside.id === id) return { block: b.aside, index, split: b };
    }
  }
  return null;
}

export function findTable(doc: DocV2, id: string): ChecklistBlock | null {
  const loc = findBlock(doc, id);
  return loc && loc.block.type === 'checklist' ? loc.block : null;
}

/** Insert after `afterId` (top level), at the top when afterId === '', or at the end. */
export function addBlock(doc: DocV2, block: Block, afterId?: string): Block {
  if (afterId === '') doc.blocks.unshift(block);
  else {
    const at = afterId ? doc.blocks.findIndex((b) => b.id === afterId) : -1;
    doc.blocks.splice(at === -1 ? doc.blocks.length : at + 1, 0, block);
  }
  return block;
}

export function removeBlock(doc: DocV2, id: string): Block | null {
  const at = doc.blocks.findIndex((b) => b.id === id);
  if (at === -1) return null;
  return doc.blocks.splice(at, 1)[0];
}

export function moveBlock(doc: DocV2, id: string, afterId: string): boolean {
  const block = removeBlock(doc, id);
  if (!block) return false;
  addBlock(doc, block, afterId);
  return true;
}

// ---------- columns ----------

export function addColumn(table: ChecklistBlock, partial: Partial<Column> & { kind: ColumnKind }, afterId?: string): Column | null {
  if (table.columns.length >= MAX_COLUMNS) return null;
  const col = createColumn({ ...partial, id: partial.id && !table.columns.some((c) => c.id === partial.id) ? partial.id : newId(), main: false });
  const at = afterId ? table.columns.findIndex((c) => c.id === afterId) : -1;
  table.columns.splice(at === -1 ? table.columns.length : at + 1, 0, col);
  return col;
}

function eachRow(rows: Row[], fn: (r: Row) => void) {
  for (const r of rows) {
    fn(r);
    eachRow(r.children, fn);
  }
}

/** Remove a column and its cells. The main column cannot be removed. */
export function removeColumn(table: ChecklistBlock, id: string): boolean {
  const at = table.columns.findIndex((c) => c.id === id);
  if (at === -1 || table.columns[at].main) return false;
  table.columns.splice(at, 1);
  eachRow(table.rows, (r) => delete r.values[id]);
  return true;
}

/** Change a column. Changing kind/options drops cells that no longer fit. */
export function editColumn(table: ChecklistBlock, id: string, patch: Partial<Omit<Column, 'id' | 'main'>>): Column | null {
  const col = table.columns.find((c) => c.id === id);
  if (!col) return null;
  if (col.main && patch.kind && patch.kind !== 'text') return null;
  const kindChanged = patch.kind !== undefined && patch.kind !== col.kind;
  Object.assign(col, patch);
  if (kindChanged && patch.options === undefined) col.options = createColumn({ kind: col.kind }).options;
  eachRow(table.rows, (r) => {
    const v = r.values[id];
    if (v === undefined || v === null) return;
    if (!fitsColumn(col, v)) delete r.values[id];
  });
  return col;
}

export function fitsColumn(col: Column, v: CellValue): boolean {
  switch (col.kind) {
    case 'check':
      return typeof v === 'boolean';
    case 'choice':
    case 'status':
    case 'priority':
      return typeof v === 'string' && col.options.includes(v);
    case 'number':
      return typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));
    case 'date':
      return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    default:
      return typeof v === 'string' || typeof v === 'number';
  }
}

// ---------- rows ----------

export interface RowLocation {
  row: Row;
  parent: Row | null;
  siblings: Row[];
  index: number;
  /** 1 = top level */
  depth: number;
}

export function locateRow(table: ChecklistBlock, id: string): RowLocation | null {
  const search = (siblings: Row[], parent: Row | null, depth: number): RowLocation | null => {
    for (let index = 0; index < siblings.length; index++) {
      const row = siblings[index];
      if (row.id === id) return { row, parent, siblings, index, depth };
      const deeper = search(row.children, row, depth + 1);
      if (deeper) return deeper;
    }
    return null;
  };
  return search(table.rows, null, 1);
}

const height = (r: Row): number => 1 + Math.max(0, ...r.children.map(height));

/** Add rows after `afterId` (same level), as children of `parentId`, or at the end. */
export function addRows(table: ChecklistBlock, rows: Row[], opts: { afterId?: string; parentId?: string } = {}): boolean {
  if (opts.parentId) {
    const loc = locateRow(table, opts.parentId);
    if (!loc || loc.depth + Math.max(...rows.map(height)) > MAX_ROW_DEPTH) return false;
    const at = opts.afterId ? loc.row.children.findIndex((c) => c.id === opts.afterId) : -1;
    loc.row.children.splice(at === -1 ? loc.row.children.length : at + 1, 0, ...rows);
    return true;
  }
  if (opts.afterId) {
    const loc = locateRow(table, opts.afterId);
    if (!loc || loc.depth - 1 + Math.max(...rows.map(height)) > MAX_ROW_DEPTH) return false;
    loc.siblings.splice(loc.index + 1, 0, ...rows);
    return true;
  }
  table.rows.push(...rows);
  return true;
}

export function removeRow(table: ChecklistBlock, id: string): Row | null {
  const loc = locateRow(table, id);
  if (!loc) return null;
  return loc.siblings.splice(loc.index, 1)[0];
}

export function moveRow(table: ChecklistBlock, id: string, direction: 'up' | 'down' | 'indent' | 'outdent'): boolean {
  const loc = locateRow(table, id);
  if (!loc) return false;
  const { siblings, index, row } = loc;
  switch (direction) {
    case 'up':
      if (index === 0) return false;
      [siblings[index - 1], siblings[index]] = [siblings[index], siblings[index - 1]];
      return true;
    case 'down':
      if (index === siblings.length - 1) return false;
      [siblings[index + 1], siblings[index]] = [siblings[index], siblings[index + 1]];
      return true;
    case 'indent':
      if (index === 0 || loc.depth + height(row) > MAX_ROW_DEPTH) return false;
      siblings.splice(index, 1);
      siblings[index - 1].children.push(row);
      return true;
    case 'outdent': {
      if (!loc.parent) return false;
      const parentLoc = locateRow(table, loc.parent.id)!;
      siblings.splice(index, 1);
      parentLoc.siblings.splice(parentLoc.index + 1, 0, row);
      return true;
    }
  }
}

/** Set one cell. The main column sets row.text. Returns false when the value doesn't fit. */
export function setCell(table: ChecklistBlock, rowId: string, columnId: string, value: CellValue): boolean {
  const loc = locateRow(table, rowId);
  const col = table.columns.find((c) => c.id === columnId);
  if (!loc || !col) return false;
  if (col.main) {
    loc.row.text = String(value ?? '');
    return true;
  }
  if (value === null || value === '') {
    delete loc.row.values[columnId];
    return true;
  }
  if (col.kind === 'number' && typeof value === 'string') value = Number(value);
  if (!fitsColumn(col, value)) return false;
  loc.row.values[columnId] = value;
  return true;
}

export function newRow(text = '', kind: Row['kind'] = 'task'): Row {
  return createRow({ text, kind });
}
