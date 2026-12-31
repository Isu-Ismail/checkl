/**
 * DocV2 -> JSON (format version 2). Keeps ids (cell values are keyed by column id and
 * tools/MCP address everything by id) but leaves out default values so files stay
 * readable. Asset bytes are embedded only when given (export); share links pass none.
 */
import { DEFAULT_OPTIONS, DEFAULT_PAGE, type Block, type Column, type DocV2, type HeaderFooter, type Row } from './types';

type Json = Record<string, unknown>;

function column(c: Column): Json {
  const out: Json = { id: c.id, kind: c.kind, label: c.label };
  if (c.width) out.width = c.width;
  if (c.main) out.main = true;
  const defaults = DEFAULT_OPTIONS[c.kind];
  if (c.options.length && JSON.stringify(c.options) !== JSON.stringify(defaults ?? [])) out.options = c.options;
  if (c.kind === 'choice' && c.style !== 'boxes') out.style = c.style;
  if (c.hiddenInPdf) out.hiddenInPdf = true;
  return out;
}

function row(r: Row, includeProgress: boolean): Json {
  const out: Json = { id: r.id };
  if (r.kind !== 'task') out.kind = r.kind;
  out.text = r.text;
  const values = Object.fromEntries(
    Object.entries(r.values).filter(([, v]) => v !== null && v !== '' && v !== undefined && (includeProgress || v !== true)),
  );
  if (Object.keys(values).length) out.values = values;
  if (r.note) out.note = r.note;
  if (r.color !== 'none') out.color = r.color;
  if (r.children.length) out.children = r.children.map((c) => row(c, includeProgress));
  return out;
}

function block(b: Block, includeProgress: boolean): Json {
  switch (b.type) {
    case 'checklist':
      return { id: b.id, type: b.type, ...(b.numbering !== 'inherit' ? { numbering: b.numbering } : {}), columns: b.columns.map(column), rows: b.rows.map((r) => row(r, includeProgress)) };
    case 'split':
      return { id: b.id, type: b.type, side: b.side, sideWidth: b.sideWidth, aside: block(b.aside, includeProgress), main: block(b.main, includeProgress) };
    case 'text':
      return { id: b.id, type: b.type, text: b.text, ...(b.style !== 'plain' ? { style: b.style } : {}), ...(b.color !== 'none' ? { color: b.color } : {}) };
    default:
      return { ...b };
  }
}

const hfEmpty = (h: HeaderFooter) => !h.left.length && !h.center.length && !h.right.length;

export interface SerializeV2Options {
  includeProgress?: boolean;
  /** asset id -> base64 bytes; assets without bytes are left out */
  assetData?: Record<string, string>;
}

export function toJsonV2(doc: DocV2, opts: SerializeV2Options = {}): Json {
  const includeProgress = opts.includeProgress ?? true;
  const out: Json = { version: 2, title: doc.title };
  if (doc.description) out.description = doc.description;
  if (Object.keys(doc.settings).length) out.settings = { ...doc.settings };
  if (doc.theme !== 'classic') out.theme = doc.theme;
  if (doc.accent !== 'none') out.accent = doc.accent;
  if (JSON.stringify(doc.page) !== JSON.stringify(DEFAULT_PAGE)) out.page = { ...doc.page };
  if (!hfEmpty(doc.header)) out.header = doc.header;
  if (!hfEmpty(doc.footer)) out.footer = doc.footer;
  if (opts.assetData) {
    const assets = Object.fromEntries(
      Object.values(doc.assets)
        .filter((a) => opts.assetData![a.id])
        .map((a) => [a.id, { mime: a.mime, w: a.w, h: a.h, ...(a.name ? { name: a.name } : {}), data: opts.assetData![a.id] }]),
    );
    if (Object.keys(assets).length) out.assets = assets;
  }
  out.blocks = doc.blocks.map((b) => block(b, includeProgress));
  return out;
}

/** Ids of every asset a doc uses (title logo, image blocks, header/footer images). */
export function usedAssetIds(doc: DocV2): Set<string> {
  const ids = new Set<string>();
  const visit = (b: Block) => {
    if ((b.type === 'title' || b.type === 'image') && b.assetId) ids.add(b.assetId);
    if (b.type === 'split') {
      visit(b.aside);
      visit(b.main);
    }
  };
  doc.blocks.forEach(visit);
  for (const hf of [doc.header, doc.footer]) for (const p of [...hf.left, ...hf.center, ...hf.right]) if (p.type === 'image') ids.add(p.assetId);
  return ids;
}
