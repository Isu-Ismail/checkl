/**
 * Validate checklist JSON into DocV2. Accepts:
 *   - version 2 (this format)
 *   - version 1 / no version with "pages" (migrated with v1ToV2 after the v1 validator)
 * Same contract as v1: lenient input, every field filled in, errors only when the data is
 * unusable; anything fixed or ignored is a warning with a path. Asset bytes are returned
 * separately (`assets`) so callers can store them in IndexedDB.
 */
import { newId } from '../types';
import { validateDoc, type Issue } from '../validate';
import { parseSettings } from '../settings';
import { createColumn, createRow } from './factory';
import { v1ToV2 } from './migrate';
import {
  BLOCK_TYPES,
  COLUMN_KINDS,
  DEFAULT_PAGE,
  FORMAT_V2,
  MAX_COLUMNS,
  MAX_ROW_DEPTH,
  PALETTE,
  THEMES,
  emptyHeaderFooter,
  type AssetData,
  type AssetMeta,
  type Block,
  type CellValue,
  type ChecklistBlock,
  type Column,
  type DocV2,
  type FieldsBlock,
  type HeaderFooter,
  type ImageBlock,
  type PaletteColor,
  type Row,
  type SlotPart,
  type TextBlock,
} from './types';

export interface ValidateV2Result {
  doc: DocV2 | null;
  /** asset bytes found in the JSON (to store), keyed by asset id in doc.assets */
  assets: AssetData[];
  errors: Issue[];
  warnings: Issue[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

class Ctx {
  errors: Issue[] = [];
  warnings: Issue[] = [];
  error(path: string, message: string) {
    this.errors.push({ path, message });
  }
  warn(path: string, message: string) {
    if (this.warnings.length < 200) this.warnings.push({ path, message });
  }
  str(o: Obj, key: string, path: string, fallback = ''): string {
    const v = o[key];
    if (v === undefined || v === null) return fallback;
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number') return String(v);
    this.warn(`${path}.${key}`, 'expected text, ignored');
    return fallback;
  }
  oneOf<T extends string>(o: Obj, key: string, allowed: readonly T[], fallback: T, path: string): T {
    const v = o[key];
    if (v === undefined || v === null) return fallback;
    if (typeof v === 'string' && (allowed as readonly string[]).includes(v)) return v as T;
    this.warn(`${path}.${key}`, `must be one of ${allowed.join(', ')}; used "${fallback}"`);
    return fallback;
  }
  bool(o: Obj, key: string, fallback: boolean, path: string): boolean {
    const v = o[key];
    if (v === undefined || v === null) return fallback;
    if (typeof v === 'boolean') return v;
    this.warn(`${path}.${key}`, 'expected true or false, ignored');
    return fallback;
  }
  num<T extends number>(o: Obj, key: string, allowed: readonly T[] | null, min: number, max: number, fallback: T, path: string): T {
    const v = o[key];
    if (v === undefined || v === null) return fallback;
    const n = typeof v === 'string' ? Number(v) : v;
    if (typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max && (!allowed || (allowed as readonly number[]).includes(n))) return n as T;
    this.warn(`${path}.${key}`, `out of range, used ${fallback}`);
    return fallback;
  }
  color(o: Obj, key: string, path: string): PaletteColor {
    return this.oneOf(o, key, PALETTE, 'none', path);
  }
  id(o: Obj): string {
    return typeof o.id === 'string' && o.id.trim() ? o.id.trim().slice(0, 64) : newId();
  }
}

// ---- header/footer ----

function parseSlotParts(ctx: Ctx, raw: unknown, path: string, assets: Set<string>): SlotPart[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    ctx.warn(path, 'must be a list, ignored');
    return [];
  }
  const out: SlotPart[] = [];
  raw.forEach((p, i) => {
    const at = `${path}[${i}]`;
    if (typeof p === 'string') return out.push({ type: 'text', text: p });
    if (!isObj(p)) return ctx.warn(at, 'ignored');
    switch (p.type) {
      case 'text':
        return out.push({ type: 'text', text: ctx.str(p, 'text', at) });
      case 'image': {
        const assetId = ctx.str(p, 'assetId', at) || ctx.str(p, 'asset_id', at);
        if (!assets.has(assetId)) return ctx.warn(at, `unknown asset "${assetId}", ignored`);
        return out.push({ type: 'image', assetId, heightMm: ctx.num(p, 'heightMm', null, 4, 60, 12, at) });
      }
      case 'pageNumber':
      case 'page_number':
        return out.push({ type: 'pageNumber' });
      case 'date':
        return out.push({ type: 'date' });
      case 'title':
        return out.push({ type: 'title' });
      case 'field':
        return out.push({ type: 'field', label: ctx.str(p, 'label', at) });
      default:
        ctx.warn(`${at}.type`, 'unknown slot part, ignored');
    }
  });
  return out;
}

function parseHeaderFooter(ctx: Ctx, raw: unknown, path: string, assets: Set<string>): HeaderFooter {
  if (raw === undefined || raw === null) return emptyHeaderFooter();
  if (!isObj(raw)) {
    ctx.warn(path, 'must be an object, ignored');
    return emptyHeaderFooter();
  }
  return {
    left: parseSlotParts(ctx, raw.left, `${path}.left`, assets),
    center: parseSlotParts(ctx, raw.center, `${path}.center`, assets),
    right: parseSlotParts(ctx, raw.right, `${path}.right`, assets),
    firstPageOnly: ctx.bool(raw, 'firstPageOnly', false, path),
  };
}

// ---- assets ----

function parseAssets(ctx: Ctx, raw: unknown): { meta: Record<string, AssetMeta>; data: AssetData[] } {
  const meta: Record<string, AssetMeta> = {};
  const data: AssetData[] = [];
  if (raw === undefined || raw === null) return { meta, data };
  if (!isObj(raw)) {
    ctx.warn('assets', 'must be an object of id -> image, ignored');
    return { meta, data };
  }
  for (const [id, a] of Object.entries(raw)) {
    const at = `assets.${id}`;
    if (!isObj(a)) {
      ctx.warn(at, 'ignored');
      continue;
    }
    const mime = ctx.oneOf(a, 'mime', ['image/png', 'image/jpeg', 'image/webp'] as const, 'image/png', at);
    const m: AssetMeta = {
      id,
      mime,
      w: ctx.num(a, 'w', null, 1, 10000, 1, at),
      h: ctx.num(a, 'h', null, 1, 10000, 1, at),
      name: ctx.str(a, 'name', at),
    };
    meta[id] = m;
    const bytes = typeof a.data === 'string' ? a.data.replace(/^data:[^,]*,/, '').replace(/\s+/g, '') : '';
    if (bytes) {
      if (!/^[A-Za-z0-9+/=]+$/.test(bytes)) ctx.warn(`${at}.data`, 'not base64, image dropped');
      else data.push({ ...m, data: bytes });
    }
  }
  return { meta, data };
}

// ---- tables ----

const CELL_OK = (v: unknown): v is CellValue => v === null || ['string', 'number', 'boolean'].includes(typeof v);

function parseColumns(ctx: Ctx, raw: unknown, path: string): Column[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    ctx.warn(path, 'missing, used Task + Done');
    return [createColumn({ kind: 'text', label: 'Task', main: true }), createColumn({ kind: 'check', label: 'Done', width: 10 })];
  }
  const cols: Column[] = [];
  const ids = new Set<string>();
  raw.forEach((c, i) => {
    const at = `${path}[${i}]`;
    if (!isObj(c)) return ctx.warn(at, 'ignored');
    if (cols.length >= MAX_COLUMNS) return ctx.warn(at, `more than ${MAX_COLUMNS} columns, ignored`);
    let id = ctx.id(c);
    if (ids.has(id)) id = newId();
    ids.add(id);
    const kind = ctx.oneOf(c, 'kind', COLUMN_KINDS, 'text', at);
    const options = Array.isArray(c.options) ? c.options.filter((o): o is string => typeof o === 'string' && !!o.trim()).map((o) => o.trim()) : undefined;
    cols.push(
      createColumn({
        id,
        kind,
        label: ctx.str(c, 'label', at),
        width: ctx.num(c, 'width', null, 0, 90, 0, at),
        main: c.main === true,
        ...(options && options.length ? { options } : {}),
        style: ctx.oneOf(c, 'style', ['boxes', 'circles', 'dropdown'] as const, kind === 'choice' ? 'boxes' : 'dropdown', at),
        hiddenInPdf: ctx.bool(c, 'hiddenInPdf', false, at),
      }),
    );
  });
  // exactly one main text column
  const mains = cols.filter((c) => c.main && c.kind === 'text');
  cols.forEach((c) => (c.main = false));
  const main = mains[0] ?? cols.find((c) => c.kind === 'text');
  if (main) main.main = true;
  else {
    ctx.warn(path, 'no text column, added "Task"');
    cols.unshift(createColumn({ kind: 'text', label: 'Task', main: true }));
    if (cols.length > MAX_COLUMNS) cols.length = MAX_COLUMNS;
  }
  return cols;
}

function parseRows(ctx: Ctx, raw: unknown, path: string, cols: Column[], depth: number): Row[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    ctx.error(path, 'must be an array');
    return [];
  }
  const main = cols.find((c) => c.main)!;
  const byLabel = new Map(cols.map((c) => [c.label.toLowerCase(), c.id]));
  const ids = new Set(cols.map((c) => c.id));
  const rows: Row[] = [];
  raw.forEach((r, i) => {
    const at = `${path}[${i}]`;
    if (typeof r === 'string') {
      if (r.trim()) rows.push(createRow({ text: r.trim() }));
      return;
    }
    if (!isObj(r)) return ctx.warn(at, 'ignored');
    const values: Record<string, CellValue> = {};
    let text = ctx.str(r, 'text', at);
    if (isObj(r.values)) {
      for (const [k, v] of Object.entries(r.values)) {
        const id = ids.has(k) ? k : byLabel.get(k.toLowerCase());
        if (!id) {
          ctx.warn(`${at}.values.${k}`, 'no such column, ignored');
          continue;
        }
        if (!CELL_OK(v)) {
          ctx.warn(`${at}.values.${k}`, 'must be text, a number, true/false or null, ignored');
          continue;
        }
        if (id === main.id) {
          if (!text && v !== null) text = String(v).trim();
        } else if (v !== null && v !== '') values[id] = v; // empty = no answer
      }
    }
    // keep choice/status/priority values within their options
    for (const c of cols) {
      const v = values[c.id];
      if (v === undefined || v === null || v === '') continue;
      if (['choice', 'status', 'priority'].includes(c.kind) && !c.options.includes(String(v))) {
        const match = c.options.find((o) => o.toLowerCase() === String(v).toLowerCase());
        if (match) values[c.id] = match;
        else {
          ctx.warn(`${at}.values.${c.id}`, `"${v}" is not one of ${c.options.join(', ')}, ignored`);
          delete values[c.id];
        }
      }
      if (c.kind === 'check' && typeof v !== 'boolean') values[c.id] = v === 'true' || v === 1 || v === 'yes';
    }
    let kind = ctx.oneOf(r, 'kind', ['task', 'section', 'note'] as const, 'task', at);
    if (r.type === 'heading' && r.kind === undefined) kind = 'section';
    const children = depth >= MAX_ROW_DEPTH ? [] : parseRows(ctx, r.children, `${at}.children`, cols, depth + 1);
    if (depth >= MAX_ROW_DEPTH && Array.isArray(r.children) && r.children.length) ctx.error(`${at}.children`, `nesting is deeper than ${MAX_ROW_DEPTH} levels`);
    if (!text && !children.length) return ctx.warn(at, 'empty row dropped');
    rows.push(createRow({ id: ctx.id(r), kind, text, values, note: ctx.str(r, 'note', at), color: ctx.color(r, 'color', at), children }));
  });
  return rows;
}

// ---- blocks ----

function parseText(ctx: Ctx, b: Obj, at: string, id: string): TextBlock {
  return { id, type: 'text', text: ctx.str(b, 'text', at), style: ctx.oneOf(b, 'style', ['plain', 'heading', 'banner'] as const, 'plain', at), color: ctx.color(b, 'color', at) };
}
function parseChecklist(ctx: Ctx, b: Obj, at: string, id: string): ChecklistBlock {
  const columns = parseColumns(ctx, b.columns, `${at}.columns`);
  return {
    id,
    type: 'checklist',
    columns,
    rows: parseRows(ctx, b.rows ?? b.items, `${at}.rows`, columns, 1),
    numbering: ctx.oneOf(b, 'numbering', ['inherit', 'none', '1', '1.1', '1a'] as const, 'inherit', at),
  };
}
function parseFields(ctx: Ctx, b: Obj, at: string, id: string): FieldsBlock {
  const fields = Array.isArray(b.fields)
    ? b.fields
        .map((f) => (typeof f === 'string' ? { label: f.trim(), value: '' } : isObj(f) ? { label: ctx.str(f, 'label', at), value: ctx.str(f, 'value', at) } : null))
        .filter((f): f is { label: string; value: string } => !!f && !!f.label)
    : [];
  return { id, type: 'fields', fields, perRow: ctx.num(b, 'perRow', [1, 2, 3, 4] as const, 1, 4, 3, at) };
}
function parseImage(ctx: Ctx, b: Obj, at: string, id: string, assets: Set<string>): ImageBlock | null {
  const assetId = ctx.str(b, 'assetId', at);
  if (!assets.has(assetId)) {
    ctx.warn(at, `unknown asset "${assetId}", image block dropped`);
    return null;
  }
  return { id, type: 'image', assetId, width: ctx.num(b, 'width', [25, 50, 75, 100] as const, 25, 100, 50, at), align: ctx.oneOf(b, 'align', ['left', 'center', 'right'] as const, 'center', at) };
}

function parseBlock(ctx: Ctx, b: unknown, at: string, assets: Set<string>, nested = false): Block | null {
  if (!isObj(b)) {
    ctx.warn(at, 'ignored');
    return null;
  }
  const type = b.type;
  if (typeof type !== 'string' || !(BLOCK_TYPES as string[]).includes(type) && type !== 'page_break') {
    ctx.warn(`${at}.type`, `unknown block type ${JSON.stringify(type)}, ignored`);
    return null;
  }
  const id = ctx.id(b);
  switch (type) {
    case 'title': {
      const assetId = ctx.str(b, 'assetId', at);
      return { id, type, showDescription: ctx.bool(b, 'showDescription', true, at), assetId: assets.has(assetId) ? assetId : '' };
    }
    case 'text':
      return parseText(ctx, b, at, id);
    case 'fields':
      return parseFields(ctx, b, at, id);
    case 'checklist':
      return parseChecklist(ctx, b, at, id);
    case 'image':
      return parseImage(ctx, b, at, id, assets);
    case 'signature': {
      const labels = Array.isArray(b.labels) ? b.labels.filter((l): l is string => typeof l === 'string' && !!l.trim()) : [];
      return { id, type, labels: labels.length ? labels : ['Name', 'Signature', 'Date'] };
    }
    case 'split': {
      if (nested) {
        ctx.warn(at, 'split inside split, ignored');
        return null;
      }
      const aside = parseBlock(ctx, b.aside, `${at}.aside`, assets, true);
      const main = parseBlock(ctx, b.main, `${at}.main`, assets, true);
      if (!aside || (aside.type !== 'text' && aside.type !== 'image')) {
        ctx.warn(`${at}.aside`, 'must be a text or image block; split dropped');
        return main && (main.type === 'checklist' || main.type === 'text' || main.type === 'fields') ? main : null;
      }
      if (!main || (main.type !== 'checklist' && main.type !== 'text' && main.type !== 'fields')) {
        ctx.warn(`${at}.main`, 'must be a checklist, text or fields block; split dropped');
        return aside;
      }
      return { id, type, side: ctx.oneOf(b, 'side', ['left', 'right'] as const, 'left', at), sideWidth: ctx.num(b, 'sideWidth', [25, 33, 40] as const, 25, 40, 33, at), aside, main };
    }
    default:
      return { id, type: 'pageBreak' };
  }
}

/** Validate a parsed JSON value (v1 or v2) into DocV2. */
export function validateDocV2(input: unknown): ValidateV2Result {
  if (isObj(input) && (input.version === undefined || Number(input.version) === 1) && (Array.isArray(input.pages) || Array.isArray(input.items))) {
    const r = validateDoc(input);
    return { doc: r.doc ? v1ToV2(r.doc) : null, assets: [], errors: r.errors, warnings: r.warnings };
  }

  const ctx = new Ctx();
  if (!isObj(input)) {
    ctx.error('', 'top level must be an object');
    return { doc: null, assets: [], errors: ctx.errors, warnings: ctx.warnings };
  }
  if (Number(input.version) !== FORMAT_V2) {
    ctx.error('version', `unsupported version ${JSON.stringify(input.version)} (this app reads 1 and 2)`);
    return { doc: null, assets: [], errors: ctx.errors, warnings: ctx.warnings };
  }

  const { meta, data } = parseAssets(ctx, input.assets);
  const assetIds = new Set(Object.keys(meta));
  const settings = parseSettings(input.settings);
  settings.issues.forEach((i) => ctx.warn(i.key ? `settings.${i.key}` : 'settings', i.message));

  const page = isObj(input.page)
    ? {
        size: ctx.oneOf(input.page, 'size', ['A4', 'LETTER'] as const, DEFAULT_PAGE.size, 'page'),
        orientation: ctx.oneOf(input.page, 'orientation', ['portrait', 'landscape'] as const, DEFAULT_PAGE.orientation, 'page'),
        margins: ctx.oneOf(input.page, 'margins', ['narrow', 'normal', 'wide'] as const, DEFAULT_PAGE.margins, 'page'),
      }
    : { ...DEFAULT_PAGE };

  const blocks: Block[] = [];
  if (!Array.isArray(input.blocks)) ctx.error('blocks', 'required array is missing');
  else
    input.blocks.forEach((b, i) => {
      const block = parseBlock(ctx, b, `blocks[${i}]`, assetIds);
      if (block) blocks.push(block);
    });

  let title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title) {
    ctx.warn('title', 'missing, used "Untitled checklist"');
    title = 'Untitled checklist';
  }

  if (ctx.errors.length) return { doc: null, assets: [], errors: ctx.errors, warnings: ctx.warnings };
  return {
    doc: {
      version: FORMAT_V2,
      title,
      description: ctx.str(input, 'description', ''),
      settings: settings.settings,
      theme: ctx.oneOf(input, 'theme', THEMES, 'classic', ''),
      accent: ctx.color(input, 'accent', ''),
      page,
      header: parseHeaderFooter(ctx, input.header, 'header', assetIds),
      footer: parseHeaderFooter(ctx, input.footer, 'footer', assetIds),
      assets: meta,
      blocks,
    },
    assets: data,
    errors: [],
    warnings: ctx.warnings,
  };
}
