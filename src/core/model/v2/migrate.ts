/**
 * v1 <-> v2 conversion.
 *
 * v1 -> v2 is lossless:
 *   doc title/description/settings  -> same fields (+ a title block)
 *   each v1 page                    -> [pageBreak before it, except the first] + [text heading = page title] + checklist
 *   v1 item task                    -> row task (check column = checked)
 *   v1 item heading                 -> row section
 *   note, children                  -> kept
 * Ids are kept, so undo history, search and focus keep working across a conversion.
 *
 * v2 -> v1 only for "simple" docs (`isSimpleV2`): what the current list editor can show
 * without dropping anything. Anything richer waits for the paper editor.
 */
import { createPage, FORMAT_VERSION, newId, type ChecklistDoc, type Item, type Page } from '../types';
import { createColumn, createDocV2, createRow } from './factory';
import type { Block, ChecklistBlock, DocV2, Row } from './types';

const CHECK_LABEL = 'Done';

function itemToRow(item: Item): Row {
  return createRow({
    id: item.id,
    kind: item.type === 'heading' ? 'section' : 'task',
    text: item.text,
    values: item.type === 'task' && item.checked ? { check: true } : {},
    note: item.note,
    children: item.children.map(itemToRow),
  });
}

export function v1ToV2(doc: ChecklistDoc): DocV2 {
  const blocks: Block[] = [{ id: newId(), type: 'title', showDescription: true, assetId: '' }];
  doc.pages.forEach((page, i) => {
    if (i > 0) blocks.push({ id: `pb_${page.id}`, type: 'pageBreak' });
    if (page.title) blocks.push({ id: `pt_${page.id}`, type: 'text', text: page.title, style: 'heading', color: 'none' });
    const table: ChecklistBlock = {
      id: page.id,
      type: 'checklist',
      columns: [createColumn({ id: 'main', kind: 'text', label: 'Task', main: true }), createColumn({ id: 'check', kind: 'check', label: CHECK_LABEL, width: 10 })],
      rows: page.items.map(itemToRow),
      numbering: 'inherit',
    };
    blocks.push(table);
  });
  return createDocV2({ title: doc.title, description: doc.description, settings: { ...doc.settings }, blocks });
}

// ---- v2 -> v1 ----

export interface SimpleCheck {
  simple: boolean;
  /** why not, in plain words (first reason found) */
  reason?: string;
}

function rowsSimple(rows: Row[], checkId: string): string | undefined {
  for (const r of rows) {
    if (r.kind === 'note') return 'note rows';
    if (r.color !== 'none') return 'colored rows';
    const keys = Object.keys(r.values).filter((k) => r.values[k] !== null && r.values[k] !== '' && r.values[k] !== false);
    if (keys.some((k) => k !== checkId)) return 'answers in extra columns';
    const deeper = rowsSimple(r.children, checkId);
    if (deeper) return deeper;
  }
  return undefined;
}

/** Can the current (v1) list editor show this doc without losing anything? */
export function isSimpleV2(doc: DocV2): SimpleCheck {
  const no = (reason: string): SimpleCheck => ({ simple: false, reason });
  if (Object.keys(doc.assets).length) return no('images');
  for (const hf of [doc.header, doc.footer]) if (hf.left.length || hf.center.length || hf.right.length) return no('a page header or footer');
  if (doc.theme !== 'classic' || doc.accent !== 'none') return no('a theme');
  if (doc.page.orientation !== 'portrait' || doc.page.margins !== 'normal') return no('page setup');

  let sawTitle = false;
  let pendingTitle = false;
  let tableOnPage = false;
  for (const [i, b] of doc.blocks.entries()) {
    switch (b.type) {
      case 'title':
        if (i !== 0 || sawTitle || b.assetId) return no('a title block with a logo or in the middle');
        sawTitle = true;
        break;
      case 'pageBreak':
        if (pendingTitle || !tableOnPage) return no('empty pages');
        pendingTitle = false;
        tableOnPage = false;
        break;
      case 'text':
        if (b.style !== 'heading' || b.color !== 'none' || pendingTitle || tableOnPage) return no('text blocks');
        pendingTitle = true;
        break;
      case 'checklist': {
        const [main, check, ...rest] = b.columns;
        if (!main?.main || main.kind !== 'text' || !check || check.kind !== 'check' || rest.length) return no('table columns');
        if (b.numbering !== 'inherit') return no('table numbering');
        if (tableOnPage) return no('several tables on one page');
        tableOnPage = true;
        const why = rowsSimple(b.rows, check.id);
        if (why) return no(why);
        pendingTitle = false;
        break;
      }
      default:
        return no(`${b.type} blocks`);
    }
  }
  return { simple: true };
}

function rowToItem(row: Row, checkId: string): Item {
  return {
    id: row.id,
    text: row.text,
    type: row.kind === 'section' ? 'heading' : 'task',
    note: row.note,
    checked: row.kind === 'task' && row.values[checkId] === true,
    children: row.children.map((c) => rowToItem(c, checkId)),
  };
}

/** Convert a simple v2 doc to v1. Returns null when `isSimpleV2` says no. */
export function v2ToV1(doc: DocV2): ChecklistDoc | null {
  if (!isSimpleV2(doc).simple) return null;
  const pages: Page[] = [];
  let current: Page | null = null;
  let title = '';
  const flush = () => {
    if (current) pages.push(current);
    current = null;
  };
  for (const b of doc.blocks) {
    if (b.type === 'pageBreak') {
      flush();
      title = '';
    } else if (b.type === 'text') {
      title = b.text;
    } else if (b.type === 'checklist') {
      flush();
      const checkId = b.columns[1].id;
      current = { id: b.id, title, items: b.rows.map((r) => rowToItem(r, checkId)) };
      title = '';
    }
  }
  flush();
  return {
    version: FORMAT_VERSION,
    title: doc.title,
    description: doc.description,
    settings: { ...doc.settings },
    pages: pages.length ? pages : [createPage()],
  };
}
