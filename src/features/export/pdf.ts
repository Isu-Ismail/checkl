/**
 * Plain PDF export. The PDF deliberately does NOT use the app's neo-brutalism
 * look: black text, thin square boxes, simple indentation, like a printed form.
 *
 * pdfmake is loaded only when the user exports (dynamic import), so it is not
 * part of the main bundle. We use the built-in Helvetica font (about 24 KB)
 * instead of the bundled Roboto (about 850 KB). Helvetica only covers the
 * Windows-1252 character set, so `pdfSafeText` replaces anything else; the Print
 * view is the fallback for other scripts.
 */
import type { Content, ContentCanvas, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ChecklistDoc, Item } from '$core/model/types';
import { downloadBlob, slugify } from '$core/utils/files';
import { formatStep, stepMap } from '$core/model/numbering';
import { isSubtreeDone } from '$core/model/tree';
import { DEFAULT_SETTINGS, type Settings } from '$core/state/ui.svelte';
import { exportMetrics } from './exportStyle';

export type PdfPageSize = 'A4' | 'LETTER';

export interface PdfOptions {
  pageSize: PdfPageSize;
  /** Display settings (Settings dialog). Missing keys use the defaults. */
  style?: Partial<Settings>;
}

/** Resolved export style; see `exportStyle`. */
type Ctx = Settings & { steps: Map<string, string>; base: number; gap: number; box: number; stepWidth: number };

// Characters 0x80-0x9F in Windows-1252 that are not in Latin-1, keyed by Unicode code point.
const WIN_ANSI_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
  0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
  0x0153, 0x017e, 0x0178,
]);

const REPLACEMENTS: Record<string, string> = {
  '‐': '-',
  '‑': '-',
  '−': '-',
  '→': '->',
  '←': '<-',
  '✓': 'v',
  '✔': 'v',
  '☐': '[ ]',
  '☑': '[x]',
  ' ': ' ',
  ' ': ' ',
};

export function encodable(cp: number): boolean {
  return (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || WIN_ANSI_EXTRA.has(cp);
}

const EMOJI = /\p{Extended_Pictographic}|[\u{FE0E}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/u;

/** Make text drawable with the standard Helvetica font. */
export function pdfSafeText(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (encodable(cp)) {
      out += ch;
    } else if (REPLACEMENTS[ch] !== undefined) {
      out += REPLACEMENTS[ch];
    } else if (EMOJI.test(ch)) {
      // drop emoji silently
    } else if (ch === '\t' || ch === '\n') {
      out += ' ';
    } else {
      const stripped = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
      out += [...stripped].every((c) => encodable(c.codePointAt(0)!)) && stripped ? stripped : '?';
    }
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

/** True when some text in the doc cannot be drawn in the PDF exactly as written. */
export function hasUnsupportedText(doc: ChecklistDoc): boolean {
  const texts: string[] = [doc.title, doc.description];
  const walk = (items: Item[]) => {
    for (const item of items) {
      texts.push(item.text, item.note);
      walk(item.children);
    }
  };
  for (const page of doc.pages) {
    texts.push(page.title);
    walk(page.items);
  }
  return texts.some((t) => [...t].some((ch) => !encodable(ch.codePointAt(0)!) && !/\s/.test(ch)));
}

const INDENT = 16;
const MARGIN = 48;
/** Page widths in PDF points. */
const PAGE_WIDTH: Record<PdfPageSize, number> = { A4: 595.28, LETTER: 612 };

export function checkbox(checked: boolean, round: boolean, size: number): ContentCanvas {
  const y = size * 0.18;
  const r = size / 2;
  const canvas: ContentCanvas['canvas'] = [
    round
      ? { type: 'ellipse', x: r, y: y + r, r1: r, r2: r, lineWidth: 0.8, lineColor: '#000000' }
      : { type: 'rect', x: 0, y, w: size, h: size, lineWidth: 0.8, lineColor: '#000000' },
  ];
  if (checked) {
    const k = size / 9;
    canvas.push({
      type: 'polyline',
      lineWidth: 1.3,
      lineColor: '#000000',
      points: [
        { x: 1.8 * k, y: y + 4.8 * k },
        { x: 3.8 * k, y: y + 7 * k },
        { x: 7.6 * k, y: y + 1.8 * k },
      ],
    });
  }
  return { canvas };
}

function itemContent(item: Item, depth: number, c: Ctx): Content[] {
  const showTicks = c.exportTicks === 'show';
  const done = showTicks && item.type === 'task' && item.checked;
  // Settings -> Finished tasks -> Hide (only when ticks are shown; a blank form keeps every row).
  if (c.doneStyle === 'hide' && done && isSubtreeDone(item)) return [];

  const left = (depth - 1) * INDENT;
  const out: Content[] = [];
  const note = item.note ? pdfSafeText(item.note) : '';
  const small = c.base * 0.86;

  if (item.type === 'heading') {
    out.push({
      stack: [
        { text: pdfSafeText(item.text), bold: true, fontSize: c.base * 1.1 },
        ...(note ? [{ text: note, fontSize: small, color: '#555555' } as Content] : []),
      ],
      margin: [left, c.gap * 2 + c.base * 0.5, 0, c.gap],
    });
  } else {
    const step = formatStep(c.steps.get(item.id), c.numbering);
    const doneLook = done ? (c.doneStyle === 'dim' ? { color: '#8a8a8a' } : { decoration: 'lineThrough' as const }) : {};
    const boxCol = { width: c.box + 2, stack: [checkbox(done, c.checkShape === 'round', c.box)] } as Content;
    // Text and note share one column, so the note lines up under the text (not under the number).
    const textStack = {
      width: '*',
      stack: [
        { text: pdfSafeText(item.text), ...doneLook },
        ...(note ? [{ text: note, fontSize: small, color: '#555555', margin: [0, 1, 0, 0] } as Content] : []),
      ],
    } as Content;
    const bodyCol = (
      step
        ? { width: '*', columns: [{ width: c.stepWidth, text: step, color: '#555555' }, textStack], columnGap: 4 }
        : textStack
    ) as Content;
    out.push({
      columns: c.checkSide === 'right' ? [bodyCol, boxCol] : [boxCol, bodyCol],
      columnGap: 8,
      margin: [left, c.gap, 0, c.gap],
      unbreakable: true,
    });
  }

  for (const child of item.children) out.push(...itemContent(child, depth + 1, c));
  return out;
}

export function buildDocDefinition(doc: ChecklistDoc, opts: PdfOptions): TDocumentDefinitions {
  const content: Content[] = [];
  const style: Settings = { ...DEFAULT_SETTINGS, ...opts.style };
  const m = exportMetrics(style);
  const steps = style.numbering !== 'none' ? stepMap(doc, false) : new Map<string, string>();
  const longest = Math.max(1, ...[...steps.values()].map((v) => formatStep(v, style.numbering).length));
  const ctx: Ctx = {
    ...style,
    steps,
    base: m.fontPt,
    gap: m.rowGapPt,
    box: m.boxPt,
    stepWidth: m.fontPt * (0.56 * longest + 0.4),
  };
  const contentWidth = PAGE_WIDTH[opts.pageSize] - MARGIN * 2;

  doc.pages.forEach((page, i) => {
    const stack: Content[] = [];
    if (i === 0) {
      stack.push({ text: pdfSafeText(doc.title), fontSize: 18, bold: true, margin: [0, 0, 0, 4] });
      if (doc.description) {
        stack.push({ text: pdfSafeText(doc.description), fontSize: 10, color: '#444444', margin: [0, 0, 0, 6] });
      }
      stack.push({
        canvas: [{ type: 'line', x1: 0, y1: 0, x2: contentWidth, y2: 0, lineWidth: 0.6, lineColor: '#000000' }],
        margin: [0, 4, 0, 10],
      });
    }
    if (page.title) {
      stack.push({ text: pdfSafeText(page.title), fontSize: 13, bold: true, margin: [0, i === 0 ? 2 : 0, 0, 6] });
    }
    for (const item of page.items) stack.push(...itemContent(item, 1, ctx));
    if (stack.length === 0) stack.push({ text: '' });

    content.push(i === 0 ? { stack } : { stack, pageBreak: 'before' });
  });

  return {
    pageSize: opts.pageSize,
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN + 8],
    info: { title: pdfSafeText(doc.title) || 'Checklist' },
    defaultStyle: { font: 'Helvetica', fontSize: ctx.base, lineHeight: m.lineHeight, color: '#000000' },
    footer: (current: number, total: number) => ({
      text: `${current} / ${total}`,
      alignment: 'center',
      fontSize: 8,
      color: '#666666',
      margin: [0, 24, 0, 0],
    }),
    content,
  };
}

type PdfMakeModule = typeof import('pdfmake/build/pdfmake');

let loader: Promise<PdfMakeModule> | null = null;

export function loadPdfMake(): Promise<PdfMakeModule> {
  loader ??= (async () => {
    const [pdfMakeMod, helveticaMod] = await Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/standard-fonts/Helvetica.js'),
    ]);
    const pdfMake = ((pdfMakeMod as { default?: PdfMakeModule }).default ?? pdfMakeMod) as PdfMakeModule;
    const helvetica = (helveticaMod as { default?: unknown }).default ?? helveticaMod;
    pdfMake.addFontContainer(helvetica as Parameters<PdfMakeModule['addFontContainer']>[0]);
    return pdfMake;
  })().catch((err) => {
    loader = null;
    throw err;
  });
  return loader;
}

export async function downloadPdf(doc: ChecklistDoc, opts: PdfOptions): Promise<void> {
  const pdfMake = await loadPdfMake();
  const blob = await pdfMake.createPdf(buildDocDefinition(doc, opts)).getBlob();
  downloadBlob(blob, `${slugify(doc.title)}.pdf`);
}
