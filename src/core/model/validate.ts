/**
 * Validate and normalize checklist JSON into the in-memory `ChecklistDoc`.
 *
 * Lenient on input (fills defaults, trims strings, accepts a few common LLM slips),
 * strict on output (the returned doc always has every field). Problems that make the
 * data unusable are `errors`; anything we silently fixed or ignored is a `warning`.
 * A doc is returned only when there are no errors.
 */
import { extractJson } from './extract';
import {
  FORMAT_VERSION,
  MAX_DEPTH,
  createPage,
  newId,
  type ChecklistDoc,
  type Item,
  type Page,
} from './types';
import { parseSettings } from './settings';

export interface Issue {
  path: string;
  message: string;
}

export interface ValidateResult {
  doc: ChecklistDoc | null;
  errors: Issue[];
  warnings: Issue[];
}

const DOC_KEYS = new Set(['version', 'title', 'description', 'settings', 'pages', '$schema']);
const PAGE_KEYS = new Set(['title', 'items']);
const ITEM_KEYS = new Set(['text', 'type', 'note', 'checked', 'children']);

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

class Ctx {
  errors: Issue[] = [];
  warnings: Issue[] = [];
  private unknownKeys = new Map<string, { path: string; count: number }>();

  error(path: string, message: string) {
    this.errors.push({ path, message });
  }

  warn(path: string, message: string) {
    this.warnings.push({ path, message });
  }

  checkKeys(obj: Obj, allowed: Set<string>, path: string) {
    for (const key of Object.keys(obj)) {
      if (allowed.has(key)) continue;
      const seen = this.unknownKeys.get(key);
      if (seen) seen.count++;
      else this.unknownKeys.set(key, { path: path ? `${path}.${key}` : key, count: 1 });
    }
  }

  finish() {
    for (const [key, { path, count }] of this.unknownKeys) {
      const times = count > 1 ? ` (${count} times)` : '';
      this.warn(path, `unknown field "${key}" ignored${times}`);
    }
  }
}

function optionalString(ctx: Ctx, obj: Obj, key: string, path: string): string {
  const v = obj[key];
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') return String(v);
  ctx.warn(`${path}.${key}`, 'expected a string, ignored');
  return '';
}

function parseItem(ctx: Ctx, raw: unknown, path: string, depth: number): Item | null {
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) {
      ctx.warn(path, 'empty item dropped');
      return null;
    }
    ctx.warn(path, 'plain string converted to { "text": ... }');
    return { id: newId(), text, type: 'task', note: '', checked: false, children: [] };
  }

  if (!isObj(raw)) {
    ctx.error(path, 'expected an object like { "text": "..." }');
    return null;
  }

  ctx.checkKeys(raw, ITEM_KEYS, path);

  let text = '';
  let textOk = true;
  if (typeof raw.text === 'string') text = raw.text.trim();
  else if (typeof raw.text === 'number') text = String(raw.text);
  else {
    textOk = false;
    ctx.error(`${path}.text`, raw.text === undefined ? 'required string is missing' : 'must be a string');
  }

  let type: Item['type'] = 'task';
  if (raw.type !== undefined) {
    if (raw.type === 'task' || raw.type === 'heading') type = raw.type;
    else ctx.warn(`${path}.type`, `unknown type ${JSON.stringify(raw.type)}, used "task"`);
  }

  const note = optionalString(ctx, raw, 'note', path);

  let checked = false;
  if (raw.checked !== undefined) {
    if (typeof raw.checked === 'boolean') checked = raw.checked;
    else ctx.warn(`${path}.checked`, 'expected true or false, ignored');
  }
  if (type === 'heading') checked = false;

  const children: Item[] = [];
  if (raw.children !== undefined && raw.children !== null) {
    if (!Array.isArray(raw.children)) {
      ctx.error(`${path}.children`, 'must be an array');
    } else if (raw.children.length > 0 && depth >= MAX_DEPTH) {
      ctx.error(`${path}.children`, `nesting is deeper than ${MAX_DEPTH} levels`);
    } else {
      raw.children.forEach((child, i) => {
        const parsed = parseItem(ctx, child, `${path}.children[${i}]`, depth + 1);
        if (parsed) children.push(parsed);
      });
    }
  }

  if (!textOk) return null;
  if (!text && children.length === 0) {
    ctx.warn(path, 'empty item dropped');
    return null;
  }
  if (!text) ctx.warn(`${path}.text`, 'empty text');
  return { id: newId(), text, type, note, checked, children };
}

function parseItems(ctx: Ctx, raw: unknown, path: string): Item[] {
  if (raw === undefined || raw === null) {
    ctx.warn(path, 'missing, used an empty list');
    return [];
  }
  if (!Array.isArray(raw)) {
    ctx.error(path, 'must be an array');
    return [];
  }
  const items: Item[] = [];
  raw.forEach((entry, i) => {
    const item = parseItem(ctx, entry, `${path}[${i}]`, 1);
    if (item) items.push(item);
  });
  return items;
}

function parsePage(ctx: Ctx, raw: unknown, path: string): Page | null {
  if (!isObj(raw)) {
    ctx.error(path, 'expected an object like { "title": "...", "items": [...] }');
    return null;
  }
  ctx.checkKeys(raw, PAGE_KEYS, path);
  return {
    id: newId(),
    title: optionalString(ctx, raw, 'title', path),
    items: parseItems(ctx, raw.items, `${path}.items`),
  };
}

/** Validate an already-parsed JSON value. */
export function validateDoc(input: unknown): ValidateResult {
  const ctx = new Ctx();

  if (!isObj(input)) {
    ctx.error('', 'top level must be an object like { "title": "...", "pages": [...] }');
    return { doc: null, errors: ctx.errors, warnings: ctx.warnings };
  }

  ctx.checkKeys(input, new Set([...DOC_KEYS, 'items']), '');

  if (input.version === undefined) {
    ctx.warn('version', `missing, assumed ${FORMAT_VERSION}`);
  } else if (Number(input.version) !== FORMAT_VERSION) {
    ctx.error('version', `unsupported version ${JSON.stringify(input.version)} (this app reads version ${FORMAT_VERSION})`);
  }

  let title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title) {
    ctx.warn('title', 'missing, used "Untitled checklist"');
    title = 'Untitled checklist';
  }

  const description = optionalString(ctx, input, 'description', '');

  const parsedSettings = parseSettings(input.settings);
  for (const issue of parsedSettings.issues) {
    ctx.warn(issue.key ? `settings.${issue.key}` : 'settings', issue.message);
  }

  let pages: Page[] = [];
  if (input.pages === undefined && Array.isArray(input.items)) {
    ctx.warn('items', 'no "pages" found, put top-level "items" on one page');
    pages = [{ id: newId(), title: '', items: parseItems(ctx, input.items, 'items') }];
  } else if (input.pages !== undefined && input.items !== undefined) {
    ctx.warn('items', 'top-level "items" ignored because "pages" is present');
  }

  if (input.pages !== undefined) {
    if (!Array.isArray(input.pages)) {
      ctx.error('pages', 'must be an array');
    } else {
      input.pages.forEach((p, i) => {
        const page = parsePage(ctx, p, `pages[${i}]`);
        if (page) pages.push(page);
      });
    }
  } else if (!Array.isArray(input.items)) {
    ctx.error('pages', 'required array is missing');
  }

  if (pages.length === 0 && ctx.errors.length === 0) {
    ctx.warn('pages', 'empty, added one empty page');
    pages.push(createPage());
  }

  ctx.finish();

  if (ctx.errors.length > 0) {
    return { doc: null, errors: ctx.errors, warnings: ctx.warnings };
  }

  return {
    doc: { version: FORMAT_VERSION, title, description, settings: parsedSettings.settings, pages },
    errors: [],
    warnings: ctx.warnings,
  };
}

/** Extract JSON from free text (e.g. an LLM reply), parse it, and validate it. */
export function parseChecklistText(text: string): ValidateResult {
  if (!text.trim()) {
    return { doc: null, errors: [{ path: '', message: 'nothing to import' }], warnings: [] };
  }
  let value: unknown;
  try {
    value = JSON.parse(extractJson(text));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { doc: null, errors: [{ path: '', message: `not valid JSON: ${message}` }], warnings: [] };
  }
  return validateDoc(value);
}

/** Human-readable one-liner for an issue. */
export function formatIssue(issue: Issue): string {
  return issue.path ? `${issue.path}: ${issue.message}` : issue.message;
}

/**
 * Rebuild a doc saved by this app (localStorage). Unlike `validateDoc` this keeps
 * ids and empty rows, because it reads our own internal shape, not user input.
 */
export function reviveDoc(raw: unknown): ChecklistDoc | null {
  if (!isObj(raw) || !Array.isArray(raw.pages)) return null;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  const item = (r: unknown): Item | null =>
    isObj(r)
      ? {
          id: str(r.id) || newId(),
          text: str(r.text),
          type: r.type === 'heading' ? 'heading' : 'task',
          note: str(r.note),
          checked: r.checked === true,
          children: list(r.children).map(item).filter((x): x is Item => x !== null),
        }
      : null;
  const pages: Page[] = raw.pages
    .filter(isObj)
    .map((p) => ({
      id: str(p.id) || newId(),
      title: str(p.title),
      items: list(p.items).map(item).filter((x): x is Item => x !== null),
    }));
  return {
    version: FORMAT_VERSION,
    title: str(raw.title),
    description: str(raw.description),
    settings: parseSettings(raw.settings).settings,
    pages: pages.length > 0 ? pages : [createPage()],
  };
}
