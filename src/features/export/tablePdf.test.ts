import { describe, expect, it } from 'vitest';
import { validateDocV2 } from '$core/model/v2/validate';
import { DEFAULT_SETTINGS } from '$core/state/ui.svelte';
import type { ChecklistBlock } from '$core/model/v2/types';
import { paperTable } from './tableExport';
import { buildTableDocDefinition, hasUnsupportedTextV2 } from './tablePdf';

const doc = validateDocV2({
  version: 2,
  title: 'Site check',
  page: { orientation: 'landscape' },
  blocks: [
    { type: 'title' },
    { type: 'text', style: 'heading', text: 'Part A' },
    {
      id: 't1',
      type: 'checklist',
      numbering: '1.1',
      columns: [
        { id: 'task', kind: 'text', label: 'Item', main: true },
        { id: 'res', kind: 'choice', label: 'Result' },
        { id: 'due', kind: 'date', label: 'Due' },
        { id: 'secret', kind: 'text', label: 'Internal', hiddenInPdf: true },
      ],
      rows: [
        { kind: 'section', text: 'Entry' },
        { id: 'r1', text: 'Gate locked', values: { res: 'Yes', due: '2027-03-12', secret: 'x' } },
        { id: 'r2', text: 'Sign posted', children: [{ id: 'r3', text: 'Readable' }] },
      ],
    },
    { type: 'pageBreak' },
    { id: 't2', type: 'checklist', columns: [{ kind: 'text', label: 'Task', main: true }, { kind: 'check', label: 'Done' }], rows: ['a'] },
  ],
}).doc!;

const t1 = doc.blocks.find((b) => b.id === 't1') as ChecklistBlock;

describe('paperTable', () => {
  it('drops hidden columns, numbers rows and keeps answers', () => {
    const t = paperTable(t1, DEFAULT_SETTINGS);
    expect(t.columns.map((c) => c.id)).toEqual(['task', 'res', 'due']);
    expect(t.lines.map((l) => l.kind)).toEqual(['section', 'task', 'task', 'task']);
    expect(t.lines[1].cells[0]).toMatchObject({ type: 'main', text: 'Gate locked', step: '1' });
    expect(t.lines[3].cells[0]).toMatchObject({ type: 'main', step: '2.1', depth: 2 });
    expect(t.lines[1].cells[1]).toEqual({ type: 'choices', options: ['Yes', 'No', 'N/A'], selected: 'Yes', round: false });
    expect(t.lines[1].done).toBe(true);
  });

  it('blank form empties every answer', () => {
    const t = paperTable(t1, { ...DEFAULT_SETTINGS, exportTicks: 'blank' });
    expect(t.lines[1].cells[1]).toMatchObject({ selected: null });
    expect(t.lines[1].cells[2]).toMatchObject({ type: 'text', text: '' });
    expect(t.lines[1].done).toBe(false);
  });

  it('hide drops finished leaf rows', () => {
    const t = paperTable(t1, { ...DEFAULT_SETTINGS, doneStyle: 'hide' });
    expect(t.lines.some((l) => l.id === 'r1')).toBe(false);
  });
});

describe('buildTableDocDefinition', () => {
  const def = buildTableDocDefinition(doc, { style: DEFAULT_SETTINGS });
  const content = def.content as unknown as Array<Record<string, unknown>>;

  it('uses the page setup and repeats the header row', () => {
    expect(def.pageOrientation).toBe('landscape');
    expect(def.pageSize).toBe('A4');
    const table = content.find((c) => 'table' in c) as { table: { headerRows: number; dontBreakRows: boolean; body: unknown[][] } };
    expect(table.table.headerRows).toBe(1);
    expect(table.table.dontBreakRows).toBe(true);
    expect(table.table.body).toHaveLength(5); // header + section + 3 rows
    const section = table.table.body[1][0] as { colSpan: number };
    expect(section.colSpan).toBe(3);
  });

  it('starts a new page after a page break', () => {
    const broken = content.filter((c) => c.pageBreak === 'before');
    expect(broken).toHaveLength(1);
  });

  it('flags text Helvetica cannot draw', () => {
    expect(hasUnsupportedTextV2(doc)).toBe(false);
    expect(hasUnsupportedTextV2({ ...doc, title: '検査' })).toBe(true);
  });
});

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('header, footer and images', () => {
  const rich = validateDocV2({
    version: 2,
    title: 'With logo',
    assets: { logo: { mime: 'image/png', w: 200, h: 60, data: PNG }, pic: { mime: 'image/png', w: 400, h: 300, data: PNG } },
    header: { left: [{ type: 'image', assetId: 'logo', heightMm: 12 }], right: ['Site safety', { type: 'date' }] },
    footer: { center: [{ type: 'pageNumber' }], right: [{ type: 'field', label: 'Checked by' }] },
    blocks: [{ type: 'title', assetId: 'logo' }, { type: 'image', assetId: 'pic', width: 50 }, { type: 'checklist', rows: ['a'] }],
  }).doc!;

  it('repeats header and footer with page numbers and reserves room for them', () => {
    const def = buildTableDocDefinition(rich, { style: DEFAULT_SETTINGS, images: { logo: PNG, pic: PNG } });
    expect(Object.keys(def.images ?? {})).toEqual(['logo', 'pic']);
    const header = (def.header as (c: number, t: number) => { stack: Array<{ columns: Array<{ stack: unknown[] }> }> })(1, 3);
    expect(header.stack[0].columns[0].stack[0]).toMatchObject({ image: 'logo' });
    const footer = JSON.stringify((def.footer as (c: number, t: number) => unknown)(2, 3));
    expect(footer).toContain('Page 2 of 3');
    expect(footer).toContain('Checked by: ____________');
    expect((def.pageMargins as number[])[1]).toBeGreaterThan(44);
    const content = def.content as unknown as Array<Record<string, unknown>>;
    expect(content[0]).toHaveProperty('columns'); // logo beside the title
    expect(content.some((c) => c.image === 'pic')).toBe(true);
  });

  it('leaves out images it has no bytes for', () => {
    const def = buildTableDocDefinition(rich, { style: DEFAULT_SETTINGS });
    expect(def.images).toBeUndefined();
    expect(JSON.stringify(def.content)).not.toContain('"image"');
  });

  it('first page only', () => {
    const def = buildTableDocDefinition({ ...rich, header: { ...rich.header, firstPageOnly: true } }, { style: DEFAULT_SETTINGS });
    const header = def.header as (c: number, t: number) => unknown;
    expect(header(1, 2)).not.toBeNull();
    expect(header(2, 2)).toBeNull();
  });
});
