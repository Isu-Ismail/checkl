import { describe, expect, it } from 'vitest';
import { validateDoc } from '../validate';
import { isSimpleV2, v1ToV2, v2ToV1 } from './migrate';
import { validateDocV2 } from './validate';
import { toJsonV2, usedAssetIds } from './serialize';
import { docProgressV2, tableProgress } from './progress';
import * as ops from './ops';
import { createDocV2, createRow } from './factory';
import type { ChecklistBlock } from './types';

const v1 = validateDoc({
  version: 1,
  title: 'Trip',
  description: 'd',
  settings: { checkSide: 'right' },
  pages: [
    { title: 'Before', items: [{ text: 'Docs', type: 'heading' }, { text: 'Passport', note: 'n', checked: true, children: [{ text: 'Expiry' }] }] },
    { items: [{ text: 'Lock door' }] },
  ],
}).doc!;

const inspection = {
  version: 2,
  title: 'Site checklist',
  theme: 'classic',
  page: { orientation: 'landscape' },
  assets: { logo: { mime: 'image/png', w: 200, h: 60, data: 'iVBORw0KGgo=' } },
  header: { right: [{ type: 'image', assetId: 'logo', heightMm: 12 }], center: ['Site safety'] },
  footer: { center: [{ type: 'page_number' }] },
  blocks: [
    { type: 'title', assetId: 'logo' },
    { type: 'text', style: 'banner', color: 'ink', text: 'Use this to identify hazards.' },
    { type: 'fields', fields: ['Job no', 'Site', 'Date'], perRow: 3 },
    {
      id: 'tbl',
      type: 'checklist',
      numbering: '1a',
      columns: [
        { id: 'task', kind: 'text', label: 'Task or condition', main: true, width: 50 },
        { id: 'res', kind: 'choice', label: 'Result' },
        { id: 'act', kind: 'text', label: 'Actions' },
      ],
      rows: [
        { kind: 'section', text: 'Site induction', color: 'lilac' },
        { id: 'r1', text: 'Induction done?', values: { res: 'yes', act: '' } },
        { id: 'r2', values: { task: 'Risk assessment on site?', Result: 'No', Actions: 'Get it' } },
      ],
    },
    { type: 'signature' },
    { type: 'nope' },
  ],
};

describe('v1 -> v2 migration', () => {
  it('is lossless and round-trips back to v1', () => {
    const d2 = v1ToV2(v1);
    expect(d2.blocks.map((b) => b.type)).toEqual(['title', 'text', 'checklist', 'pageBreak', 'checklist']);
    const t = d2.blocks[2] as ChecklistBlock;
    expect(t.rows[0]).toMatchObject({ kind: 'section', text: 'Docs' });
    expect(t.rows[1]).toMatchObject({ text: 'Passport', note: 'n', values: { check: true } });
    expect(t.rows[1].children[0].text).toBe('Expiry');
    expect(d2.settings).toEqual({ checkSide: 'right' });
    expect(isSimpleV2(d2)).toEqual({ simple: true });
    expect(v2ToV1(d2)).toEqual(v1); // ids kept, so exactly equal
  });

  it('validateDocV2 accepts v1 JSON too', () => {
    const r = validateDocV2({ title: 'x', pages: [{ items: ['a'] }] });
    expect(r.doc?.version).toBe(2);
  });
});

describe('validateDocV2', () => {
  const r = validateDocV2(inspection);
  const table = r.doc!.blocks.find((b) => b.type === 'checklist') as ChecklistBlock;

  it('parses blocks, page, header/footer and assets', () => {
    expect(r.errors).toEqual([]);
    expect(r.doc!.blocks.map((b) => b.type)).toEqual(['title', 'text', 'fields', 'checklist', 'signature']);
    expect(r.doc!.page).toEqual({ size: 'A4', orientation: 'landscape', margins: 'normal' });
    expect(r.doc!.header.right[0]).toEqual({ type: 'image', assetId: 'logo', heightMm: 12 });
    expect(r.doc!.header.center[0]).toEqual({ type: 'text', text: 'Site safety' });
    expect(r.doc!.footer.center[0]).toEqual({ type: 'pageNumber' });
    expect(r.assets).toEqual([{ id: 'logo', mime: 'image/png', w: 200, h: 60, name: '', data: 'iVBORw0KGgo=' }]);
    expect(r.warnings.some((w) => w.path === 'blocks[5].type')).toBe(true);
  });

  it('maps values by column id or label and normalizes choices', () => {
    expect(table.columns[1].options).toEqual(['Yes', 'No', 'N/A']);
    expect(table.rows[1].values).toEqual({ res: 'Yes' });
    expect(table.rows[2]).toMatchObject({ text: 'Risk assessment on site?', values: { res: 'No', act: 'Get it' } });
  });

  it('makes exactly one main text column', () => {
    const t = validateDocV2({ version: 2, title: 't', blocks: [{ type: 'checklist', columns: [{ kind: 'check', label: 'Done' }], rows: ['a'] }] });
    const cols = (t.doc!.blocks[0] as ChecklistBlock).columns;
    expect(cols.filter((c) => c.main)).toHaveLength(1);
    expect(cols[0]).toMatchObject({ kind: 'text', main: true });
  });

  it('rejects unknown versions and bad structure', () => {
    expect(validateDocV2({ version: 3, title: 'x', blocks: [] }).doc).toBeNull();
    expect(validateDocV2({ version: 2, title: 'x' }).errors[0].path).toBe('blocks');
  });

  it('round-trips through toJsonV2 with assets', () => {
    const json = toJsonV2(r.doc!, { assetData: { logo: 'iVBORw0KGgo=' } });
    const again = validateDocV2(JSON.parse(JSON.stringify(json)));
    expect(again.errors).toEqual([]);
    expect(again.doc).toEqual(r.doc);
    expect(again.assets).toEqual(r.assets);
    expect('assets' in toJsonV2(r.doc!)).toBe(false); // share links: no bytes
    expect([...usedAssetIds(r.doc!)]).toEqual(['logo']);
  });

  it('is not simple (so the list editor will not open it)', () => {
    expect(isSimpleV2(r.doc!).simple).toBe(false);
    expect(v2ToV1(r.doc!)).toBeNull();
  });
});

describe('v2 progress and ops', () => {
  it('done rule: check, then choices, then status', () => {
    const t = validateDocV2(inspection).doc!.blocks[3] as ChecklistBlock;
    expect(tableProgress(t)).toEqual({ done: 2, total: 2 });
    const d = v1ToV2(v1);
    expect(docProgressV2(d)).toEqual({ done: 1, total: 3 });
  });

  it('columns: add, edit kind drops bad cells, cannot remove main', () => {
    const d = v1ToV2(v1);
    const t = d.blocks[2] as ChecklistBlock;
    const col = ops.addColumn(t, { kind: 'status', label: 'Status' })!;
    expect(ops.setCell(t, t.rows[1].id, col.id, 'In progress')).toBe(true);
    expect(ops.setCell(t, t.rows[1].id, col.id, 'Nope')).toBe(false);
    ops.editColumn(t, col.id, { kind: 'date' });
    expect(t.rows[1].values[col.id]).toBeUndefined();
    expect(ops.removeColumn(t, 'main')).toBe(false);
    expect(ops.removeColumn(t, col.id)).toBe(true);
  });

  it('rows: add after/under, move, remove', () => {
    const d = v1ToV2(v1);
    const t = d.blocks[2] as ChecklistBlock;
    const passport = t.rows[1];
    ops.addRows(t, [createRow({ text: 'Visa' })], { afterId: passport.id });
    expect(t.rows.map((r) => r.text)).toEqual(['Docs', 'Passport', 'Visa']);
    ops.addRows(t, [createRow({ text: 'Copy' })], { parentId: passport.id });
    expect(passport.children.map((r) => r.text)).toEqual(['Expiry', 'Copy']);
    const visa = t.rows[2];
    expect(ops.moveRow(t, visa.id, 'indent')).toBe(true);
    expect(passport.children.map((r) => r.text)).toEqual(['Expiry', 'Copy', 'Visa']);
    expect(ops.moveRow(t, visa.id, 'outdent')).toBe(true);
    expect(ops.removeRow(t, visa.id)?.text).toBe('Visa');
  });

  it('blocks: add, move, remove, find inside split', () => {
    const d = createDocV2();
    const text = ops.addBlock(d, { id: 'x', type: 'text', text: 'hi', style: 'plain', color: 'none' }, '');
    expect(d.blocks[0]).toBe(text);
    expect(ops.moveBlock(d, 'x', d.blocks[2].id)).toBe(true);
    expect(d.blocks.at(-1)!.id).toBe('x');
    d.blocks.push({ id: 's', type: 'split', side: 'left', sideWidth: 33, aside: { id: 'a', type: 'text', text: '', style: 'plain', color: 'none' }, main: d.blocks[1] as ChecklistBlock });
    expect(ops.findBlock(d, 'a')?.split?.id).toBe('s');
    expect(ops.removeBlock(d, 'x')?.id).toBe('x');
  });
});

import { parseAnyChecklistText } from './importAny';
import { fitSize } from '../../assets/image';

describe('import v1 or v2 into the list editor', () => {
  it('opens simple v2 files and refuses rich ones without changing anything', () => {
    const simple = JSON.stringify(toJsonV2(v1ToV2(v1)));
    const ok = parseAnyChecklistText(simple);
    expect(ok.errors).toEqual([]);
    expect(ok.doc!.pages.map((p) => p.items.map((i) => i.text))).toEqual([['Docs', 'Passport'], ['Lock door']]);
    const rich = parseAnyChecklistText(JSON.stringify(inspection));
    expect(rich.doc).toBeNull();
    expect(rich.errors[0].message).toMatch(/version 2 checklist with images/);
    expect(parseAnyChecklistText('{"title":"x","pages":[{"items":["a"]}]}').doc).not.toBeNull();
    expect(parseAnyChecklistText('{oops').errors[0].message).toMatch(/not valid JSON/);
  });

  it('image fitting keeps the aspect ratio', () => {
    expect(fitSize(3200, 1600)).toEqual({ w: 1600, h: 800 });
    expect(fitSize(400, 300)).toEqual({ w: 400, h: 300 });
  });
});

import { parseImport } from './importAny';

describe('parseImport picks the editor', () => {
  it('rich v2 opens as a table with its image bytes; simple v2 and v1 open as lists', () => {
    const rich = parseImport(JSON.stringify(inspection));
    expect(rich.kind).toBe('table');
    expect(rich.assets.map((a) => a.id)).toEqual(['logo']);
    expect(parseImport(JSON.stringify(toJsonV2(v1ToV2(v1)))).kind).toBe('list');
    expect(parseImport('{"title":"x","pages":[{"items":["a"]}]}').kind).toBe('list');
    expect(parseImport('{oops').kind).toBeNull();
  });
});
