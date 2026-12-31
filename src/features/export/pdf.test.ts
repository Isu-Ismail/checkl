import { describe, expect, it } from 'vitest';
import { validateDoc } from '$core/model/validate';
import { buildDocDefinition, hasUnsupportedText, pdfSafeText } from './pdf';

describe('pdfSafeText', () => {
  it('keeps Latin-1 and Windows-1252 punctuation', () => {
    expect(pdfSafeText('Café — “quoted” €5…')).toBe('Café — “quoted” €5…');
  });
  it('drops emoji and replaces unsupported characters', () => {
    expect(pdfSafeText('Pack 🎒 bag ✓')).toBe('Pack bag v');
    expect(pdfSafeText('Ωmega')).toBe('?mega');
  });
});

describe('buildDocDefinition', () => {
  const doc = validateDoc({
    version: 1,
    title: 'T',
    pages: [{ items: [{ text: 'a' }] }, { title: 'Two', items: [{ text: 'b' }] }],
  }).doc!;

  it('starts every page after the first on a new PDF page', () => {
    const def = buildDocDefinition(doc, { pageSize: 'A4' });
    const content = def.content as unknown as Array<Record<string, unknown>>;
    expect(content).toHaveLength(2);
    expect(content[0].pageBreak).toBeUndefined();
    expect(content[1].pageBreak).toBe('before');
    expect((def.defaultStyle as Record<string, unknown>).font).toBe('Helvetica');
  });

  it('flags unsupported text', () => {
    expect(hasUnsupportedText(doc)).toBe(false);
    expect(hasUnsupportedText({ ...doc, title: 'नमस्ते' })).toBe(true);
  });

  it('follows checkbox side and numbering settings', () => {
    const def = buildDocDefinition(doc, { pageSize: 'A4', style: { checkSide: 'right', numbering: 'steps' } });
    const page = (def.content as unknown as Array<{ stack: Array<Record<string, unknown>> }>)[0];
    const row = page.stack.find((c) => 'columns' in c) as { columns: Array<Record<string, unknown>> };
    expect(row.columns[0].width).toBe('*'); // text first, box on the right
    // step number is its own column so notes line up under the text
    const stepCol = (row.columns[0].columns as Array<{ text: string }>)[0];
    expect(stepCol.text).toBe('1');
  });

  it('applies done style, hide, shape and text size', () => {
    const d = validateDoc({
      version: 1,
      title: 'T',
      pages: [{ items: [{ text: 'done', checked: true }, { text: 'open' }] }],
    }).doc!;
    const rows = (style: object) =>
      ((buildDocDefinition(d, { pageSize: 'A4', style }).content as unknown as Array<{ stack: Array<Record<string, unknown>> }>)[0].stack).filter(
        (c) => 'columns' in c,
      ) as Array<{ columns: Array<{ stack: Array<{ text: Array<Record<string, unknown>>; canvas?: Array<{ type: string }> }> }> }>;

    expect((rows({ doneStyle: 'strike' })[0].columns[1].stack[0] as unknown as { decoration: string }).decoration).toBe('lineThrough');
    expect((rows({ doneStyle: 'dim' })[0].columns[1].stack[0] as unknown as { color: string }).color).toBe('#8a8a8a');
    expect(rows({ doneStyle: 'hide' })).toHaveLength(1);
    expect(rows({ doneStyle: 'hide', exportTicks: 'blank' })).toHaveLength(2); // blank form keeps every row
    expect(rows({ checkShape: 'round' })[0].columns[0].stack[0].canvas![0].type).toBe('ellipse');
    const big = buildDocDefinition(d, { pageSize: 'A4', style: { fontSize: 20, lineHeight: 1.8 } });
    expect((big.defaultStyle as { fontSize: number; lineHeight: number }).fontSize).toBeCloseTo(13.1, 1);
    expect((big.defaultStyle as { lineHeight: number }).lineHeight).toBe(1.8);
  });
});
