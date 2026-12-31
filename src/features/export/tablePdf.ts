/**
 * Plain PDF of a table checklist (format v2). Same look rules as the list PDF (pdf.ts):
 * Helvetica, black text, thin lines, square or round boxes; the only fill is a light
 * gray for the header row and section bands.
 *
 * Long tables continue on the next page with the header row repeated (pdfmake
 * `headerRows: 1`), and a row is never split across pages (`dontBreakRows`).
 * Page breaks in the doc start a new page. The header and footer (doc.header / footer,
 * three slots each) repeat on every page; without a footer the PDF shows "n / total".
 * Images (title logo, image blocks, header/footer logos) are passed in as PNG/JPEG data
 * URLs (`images`); images that are missing are simply left out.
 */
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { DocV2, HeaderFooter, PageSetup, TitleBlock } from '$core/model/v2/types';
import { usedAssetIds } from '$core/model/v2/serialize';
import { assetPdfDataUrl } from '$core/assets/assetStore';
import { MM_TO_PT, SLOTS, hfHeightPt, isEmptyHf, partText } from './slots';
import { DEFAULT_SETTINGS, type Settings } from '$core/state/ui.svelte';
import { downloadBlob, slugify } from '$core/utils/files';
import { exportMetrics } from './exportStyle';
import { checkbox, encodable, loadPdfMake, pdfSafeText, type PdfPageSize } from './pdf';
import { docTexts, paperBlocks, paperTable, type PaperCell, type PaperColumn } from './tableExport';

export interface TablePdfOptions {
  /** overrides doc.page.size */
  pageSize?: PdfPageSize;
  style?: Partial<Settings>;
  /** asset id -> PNG/JPEG data URL */
  images?: Record<string, string>;
}

const MARGINS: Record<PageSetup['margins'], number> = { narrow: 28, normal: 44, wide: 64 };
const PAGE_PT: Record<PdfPageSize, [number, number]> = { A4: [595.28, 841.89], LETTER: [612, 792] };
const FILL = '#eeeeee';
const INNER = '#9a9a9a';

export function hasUnsupportedTextV2(doc: DocV2): boolean {
  return docTexts(doc).some((t) => [...t].some((ch) => !encodable(ch.codePointAt(0)!) && !/\s/.test(ch)));
}

interface Ctx {
  base: number;
  small: number;
  box: number;
  gap: number;
  lineHeight: number;
  s: Settings;
}

function widthOf(col: PaperColumn, ctx: Ctx, contentWidth: number): number | string {
  if (col.width > 0) return Math.round((contentWidth * col.width) / 100);
  if (col.main) return '*';
  switch (col.kind) {
    case 'check':
      return Math.max(ctx.box + 10, 28);
    case 'date':
      return ctx.base * 6.4;
    case 'text':
    case 'person':
      return '*';
    default:
      return 'auto';
  }
}

function centered(content: Content, width: number): Content {
  return { columns: [{ width: '*', text: '' }, { width, stack: [content] }, { width: '*', text: '' }], columnGap: 0 } as Content;
}

function cellContent(cell: PaperCell, done: boolean, ctx: Ctx): TableCell {
  switch (cell.type) {
    case 'main': {
      const look = done ? (ctx.s.doneStyle === 'dim' ? { color: '#8a8a8a' } : { decoration: 'lineThrough' as const }) : {};
      const text = cell.step ? [{ text: `${cell.step}  `, color: '#555555' }, { text: pdfSafeText(cell.text), ...look }] : [{ text: pdfSafeText(cell.text), ...look }];
      return {
        stack: [{ text }, ...(cell.note ? [{ text: pdfSafeText(cell.note), fontSize: ctx.small, color: '#555555', margin: [0, 1, 0, 0] } as Content] : [])],
        margin: [(cell.depth - 1) * 12, 0, 0, 0],
      } as TableCell;
    }
    case 'check':
      return centered(checkbox(cell.checked, cell.round, ctx.box), ctx.box + 1) as TableCell;
    case 'choices':
      return {
        columns: cell.options.flatMap((o) => [
          { width: ctx.box * 0.9 + 1, stack: [checkbox(cell.selected === o, cell.round, ctx.box * 0.9)] },
          { width: 'auto', text: pdfSafeText(o), fontSize: ctx.small, margin: [0, 0, 5, 0] },
        ]),
        columnGap: 3,
      } as TableCell;
    case 'text':
      return { text: pdfSafeText(cell.text), alignment: cell.align };
  }
}

function tableContent(block: Extract<DocV2['blocks'][number], { type: 'checklist' }>, ctx: Ctx, contentWidth: number): Content {
  const t = paperTable(block, ctx.s);
  const n = Math.max(1, t.columns.length);
  const header: TableCell[] = t.columns.map((c) => ({ text: pdfSafeText(c.label), bold: true, fontSize: ctx.small, alignment: c.center ? 'center' : 'left' }));
  const span = (cell: TableCell): TableCell[] => [{ ...(cell as object), colSpan: n } as TableCell, ...Array.from({ length: n - 1 }, () => ({}) as TableCell)];

  const body: TableCell[][] = [header];
  for (const line of t.lines) {
    if (line.kind === 'section') body.push(span({ text: pdfSafeText(line.text), bold: true, fillColor: FILL, margin: [(line.depth - 1) * 12, 0, 0, 0] }));
    else if (line.kind === 'note') body.push(span({ text: pdfSafeText(line.text), italics: true, color: '#444444', fontSize: ctx.small, margin: [(line.depth - 1) * 12, 0, 0, 0] }));
    else body.push(line.cells.map((c) => cellContent(c, line.done, ctx)));
  }
  if (body.length === 1) body.push(span({ text: '' }));

  const last = (i: number, len: number) => i === 0 || i === len;
  return {
    table: { headerRows: 1, dontBreakRows: true, widths: t.columns.map((c) => widthOf(c, ctx, contentWidth)), body },
    layout: {
      hLineWidth: (i, node) => (last(i, node.table.body.length) || i === 1 ? 0.8 : 0.4),
      vLineWidth: (i, node) => (last(i, node.table.widths?.length ?? n) ? 0.8 : 0.4),
      hLineColor: (i, node) => (last(i, node.table.body.length) || i === 1 ? '#000000' : INNER),
      vLineColor: (i, node) => (last(i, node.table.widths?.length ?? n) ? '#000000' : INNER),
      fillColor: (row) => (row === 0 ? FILL : null),
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => ctx.gap + 1,
      paddingBottom: () => ctx.gap + 1,
    },
    margin: [0, 2, 0, 10],
  } as Content;
}

function hfContent(hf: HeaderFooter, doc: DocV2, images: Record<string, string>, ctx: Ctx, page: { current: number; total: number }, contentWidth: number): Content {
  return {
    columns: SLOTS.map((slot) => ({
      width: '*',
      stack: hf[slot].flatMap((p): Content[] => {
        if (p.type === 'image') return images[p.assetId] ? [{ image: p.assetId, fit: [contentWidth / 3, p.heightMm * MM_TO_PT], alignment: slot }] : [];
        return [{ text: pdfSafeText(partText(p, doc.title, page)), alignment: slot }];
      }),
    })),
    columnGap: 8,
    fontSize: ctx.small,
    color: '#333333',
  } as Content;
}

export function buildTableDocDefinition(doc: DocV2, opts: TablePdfOptions = {}): TDocumentDefinitions {
  const images = opts.images ?? {};
  const s: Settings = { ...DEFAULT_SETTINGS, ...opts.style };
  const m = exportMetrics(s);
  const ctx: Ctx = { base: m.fontPt, small: m.fontPt * 0.86, box: m.boxPt, gap: m.rowGapPt, lineHeight: m.lineHeight, s };
  const size = opts.pageSize ?? doc.page.size;
  const landscape = doc.page.orientation === 'landscape';
  const [w, h] = PAGE_PT[size];
  const margin = MARGINS[doc.page.margins];
  const contentWidth = (landscape ? Math.max(w, h) : Math.min(w, h)) - margin * 2;

  const titleBlock = doc.blocks.find((b): b is TitleBlock => b.type === 'title');
  const showDescription = titleBlock?.showDescription ?? true;
  const titleStack: Content[] = [{ text: pdfSafeText(doc.title), fontSize: 18, bold: true, margin: [0, 0, 0, 4] }];
  if (doc.description && showDescription) titleStack.push({ text: pdfSafeText(doc.description), fontSize: 10, color: '#444444', margin: [0, 0, 0, 6] });
  const logo = titleBlock?.assetId && images[titleBlock.assetId] ? titleBlock.assetId : '';
  const content: Content[] = logo
    ? [{ columns: [{ width: 'auto', image: logo, fit: [130, 46] }, { width: '*', stack: titleStack }], columnGap: 12 } as Content]
    : titleStack;
  content.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: contentWidth, y2: 0, lineWidth: 0.6, lineColor: '#000000' }], margin: [0, 4, 0, 10] });

  let breakNext = false;
  const push = (c: Content) => {
    content.push(breakNext ? ({ stack: [c], pageBreak: 'before' } as Content) : c);
    breakNext = false;
  };

  for (const b of paperBlocks(doc)) {
    switch (b.type) {
      case 'pageBreak':
        breakNext = true;
        break;
      case 'text':
        if (!b.text.trim()) break;
        if (b.style === 'heading') push({ text: pdfSafeText(b.text), bold: true, fontSize: ctx.base * 1.25, margin: [0, 6, 0, 4] });
        else if (b.style === 'banner')
          push({ table: { widths: ['*'], body: [[{ text: pdfSafeText(b.text), bold: true }]] }, layout: { hLineWidth: () => 0.8, vLineWidth: () => 0.8, paddingTop: () => 5, paddingBottom: () => 5, paddingLeft: () => 6, paddingRight: () => 6 }, margin: [0, 2, 0, 8] });
        else push({ text: pdfSafeText(b.text), margin: [0, 0, 0, 6] });
        break;
      case 'checklist':
        push(tableContent(b, ctx, contentWidth));
        break;
      case 'fields': {
        if (!b.fields.length) break;
        const rows: TableCell[][] = [];
        for (let i = 0; i < b.fields.length; i += b.perRow) {
          const chunk = b.fields.slice(i, i + b.perRow).map((f) => ({ text: [{ text: `${pdfSafeText(f.label)}: `, bold: true }, pdfSafeText(f.value)] }) as TableCell);
          while (chunk.length < b.perRow) chunk.push({ text: '' });
          rows.push(chunk);
        }
        push({ table: { widths: Array.from({ length: b.perRow }, () => '*'), body: rows }, layout: { hLineWidth: () => 0.6, vLineWidth: () => 0.6, paddingTop: () => 6, paddingBottom: () => 6 }, margin: [0, 2, 0, 10] });
        break;
      }
      case 'signature':
        push({
          columns: b.labels.map((l) => ({
            width: '*',
            stack: [
              { canvas: [{ type: 'line', x1: 0, y1: 0, x2: (contentWidth - 16 * (b.labels.length - 1)) / b.labels.length, y2: 0, lineWidth: 0.6 }], margin: [0, 26, 0, 3] },
              { text: pdfSafeText(l), fontSize: ctx.small, color: '#444444' },
            ],
          })),
          columnGap: 16,
          margin: [0, 6, 0, 10],
        } as Content);
        break;
      case 'image':
        if (images[b.assetId]) {
          const meta = doc.assets[b.assetId];
          const width = (contentWidth * b.width) / 100;
          const height = meta ? (width * meta.h) / meta.w : width;
          push({ image: b.assetId, fit: [width, Math.min(height, 520)], alignment: b.align, margin: [0, 2, 0, 10] } as Content);
        }
        break;
      default:
        break; // title (drawn above)
    }
  }

  const lineH = ctx.small * 1.35;
  const headerH = isEmptyHf(doc.header) ? 0 : hfHeightPt(doc.header, lineH);
  const footerH = isEmptyHf(doc.footer) ? 0 : hfHeightPt(doc.footer, lineH);
  const EDGE = 20;
  const top = headerH ? Math.max(margin, EDGE + headerH + 12) : margin;
  const bottom = Math.max(margin + 8, footerH ? EDGE + footerH + 12 : 0);
  const used = new Set([...usedAssetIds(doc)].filter((id) => images[id]));

  return {
    pageSize: size,
    pageOrientation: doc.page.orientation,
    pageMargins: [margin, top, margin, bottom],
    ...(used.size ? { images: Object.fromEntries([...used].map((id) => [id, images[id]])) } : {}),
    ...(headerH
      ? {
          header: (current: number, total: number) =>
            doc.header.firstPageOnly && current > 1 ? null : ({ stack: [hfContent(doc.header, doc, images, ctx, { current, total }, contentWidth)], margin: [margin, EDGE, margin, 0] } as Content),
        }
      : {}),
    info: { title: pdfSafeText(doc.title) || 'Checklist' },
    defaultStyle: { font: 'Helvetica', fontSize: ctx.base, lineHeight: m.lineHeight, color: '#000000' },
    footer: (current: number, total: number) =>
      footerH
        ? doc.footer.firstPageOnly && current > 1
          ? null
          : ({ stack: [hfContent(doc.footer, doc, images, ctx, { current, total }, contentWidth)], margin: [margin, bottom - EDGE - footerH, margin, 0] } as Content)
        : ({ text: `${current} / ${total}`, alignment: 'center', fontSize: 8, color: '#666666', margin: [0, 24, 0, 0] } as Content),
    content,
  };
}

/** Load every image the doc uses as a PDF-ready data URL (missing ones are skipped). */
export async function loadPdfImages(doc: DocV2): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of usedAssetIds(doc)) {
    try {
      const url = await assetPdfDataUrl(id);
      if (url) out[id] = url;
    } catch {
      // an unreadable image is left out of the PDF
    }
  }
  return out;
}

export async function downloadTablePdf(doc: DocV2, opts: TablePdfOptions = {}): Promise<void> {
  const [pdfMake, images] = await Promise.all([loadPdfMake(), opts.images ? Promise.resolve(opts.images) : loadPdfImages(doc)]);
  const blob = await pdfMake.createPdf(buildTableDocDefinition(doc, { ...opts, images })).getBlob();
  downloadBlob(blob, `${slugify(doc.title)}.pdf`);
}
