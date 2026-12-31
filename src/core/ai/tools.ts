/**
 * The AI tool contract: what an AI model (in-app chat now, the local checkl-bridge
 * later) may do to the open checklist. Pure TypeScript, no Svelte, unit-tested.
 *
 * - `TOOL_DECLARATIONS`: name, description and parameters (JSON Schema subset that
 *   Gemini's function calling accepts: object/string/number/boolean/array, enum,
 *   required; no anyOf, no free-form objects).
 * - `runTool(doc, name, args)`: runs one call against the doc (mutating it in place)
 *   and returns a JSON-safe result for the model plus a one-line summary for people.
 *
 * Items are addressed by their `id` (stable while the checklist is open) as returned
 * by get_checklist / find_items. Pages are 1-based numbers, like the UI.
 */
import { MAX_DEPTH, createPage, type ChecklistDoc, type Item } from '../model/types';
import * as tree from '../model/tree';
import { validateDoc } from '../model/validate';
import { buildIndex, search } from '../model/search';
import { CHOICES, RANGES, parseSettings } from '../model/settings';

export interface ToolResult {
  /** sent back to the model */
  result: Record<string, unknown>;
  /** shown in the chat, e.g. "Added 3 items to page 2" */
  summary: string;
  /** true when the doc was modified */
  changed: boolean;
}

type Schema = {
  type: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array';
  description?: string;
  enum?: string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
};

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters: Schema;
}

const itemSchema = (withChildren: boolean): Schema => ({
  type: 'object',
  properties: {
    text: { type: 'string', description: 'Short item text (under 90 characters).' },
    type: { type: 'string', enum: ['task', 'heading'], description: 'task (default, has a checkbox) or heading (groups tasks, no checkbox).' },
    note: { type: 'string', description: 'Optional extra detail shown under the text.' },
    checked: { type: 'boolean' },
    ...(withChildren
      ? { children: { type: 'array', description: 'Sub-steps (one level; add deeper levels with parent_id).', items: itemSchema(false) } }
      : {}),
  },
  required: ['text'],
});

const settingsProperties: Record<string, Schema> = {
  ...Object.fromEntries(Object.entries(CHOICES).map(([k, v]) => [k, { type: 'string', enum: [...v] } as Schema])),
  ...Object.fromEntries(
    Object.entries(RANGES).map(([k, r]) => [k, { type: 'number', description: `${r.min} to ${r.max}` } as Schema]),
  ),
};

export const TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'get_checklist',
    description:
      'Read the whole open checklist: title, description, settings and every page with its items. Each item has an id (use it in other tools) and a location label like "Page 1 · Part 2 · Step 3".',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'find_items',
    description: 'Fuzzy search item text and notes. Returns matching items with ids and location labels.',
    parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
  {
    name: 'replace_checklist',
    description:
      'Replace the entire checklist with a new one. Use for "make a new checklist" or big rewrites. checklist_json is a JSON string in the checkl format: {"version":1,"title":...,"description"?:...,"settings"?:{...},"pages":[{"title"?:...,"items":[{"text":...,"type"?:"task"|"heading","note"?:...,"children"?:[...]}]}]}.',
    parameters: { type: 'object', properties: { checklist_json: { type: 'string' } }, required: ['checklist_json'] },
  },
  {
    name: 'add_items',
    description:
      'Add items. Without after_id/parent_id they go to the end of the page. With after_id they go right after that item (same level). With parent_id they become sub-steps of that item.',
    parameters: {
      type: 'object',
      properties: {
        page: { type: 'integer', description: 'Page number, 1-based. Use one more than the page count to add a new page.' },
        after_id: { type: 'string' },
        parent_id: { type: 'string' },
        items: { type: 'array', items: itemSchema(true) },
      },
      required: ['items'],
    },
  },
  {
    name: 'edit_item',
    description: 'Change an item. Only the given fields change. checked ticks or unticks a task.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        text: { type: 'string' },
        note: { type: 'string', description: 'Empty string removes the note.' },
        checked: { type: 'boolean' },
        type: { type: 'string', enum: ['task', 'heading'] },
      },
      required: ['id'],
    },
  },
  {
    name: 'move_item',
    description: 'Move an item one step: up, down, indent (become a sub-step of the item above) or outdent.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' }, direction: { type: 'string', enum: ['up', 'down', 'indent', 'outdent'] } },
      required: ['id', 'direction'],
    },
  },
  {
    name: 'remove_item',
    description: 'Delete an item and its sub-steps.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'add_page',
    description: 'Add an empty page (each page prints on its own PDF page).',
    parameters: {
      type: 'object',
      properties: { title: { type: 'string' }, after_page: { type: 'integer', description: '1-based; default: at the end.' } },
    },
  },
  {
    name: 'edit_page',
    description: 'Rename a page, or delete it with remove=true.',
    parameters: {
      type: 'object',
      properties: { page: { type: 'integer' }, title: { type: 'string' }, remove: { type: 'boolean' } },
      required: ['page'],
    },
  },
  {
    name: 'split_page',
    description: 'Start a new page at a top-level item: that item and everything after it on its page move to a new page.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'set_info',
    description: 'Change the checklist title and/or description.',
    parameters: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' } } },
  },
  {
    name: 'set_settings',
    description:
      'Change how this checklist looks: checkbox side/shape, step numbers, finished-task style, PDF ticks, font size (px), line height, row spacing (px). Only when the user asks for a look.',
    parameters: { type: 'object', properties: settingsProperties },
  },
];

// ---------- helpers ----------

type Args = Record<string, unknown>;

const ok = (result: Record<string, unknown>, summary: string, changed = true): ToolResult => ({
  result: { ok: true, ...result },
  summary,
  changed,
});
const fail = (error: string): ToolResult => ({ result: { ok: false, error }, summary: `Could not: ${error}`, changed: false });

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Math.trunc(Number(v)) : undefined);

/** Parse model-supplied items through the normal lenient validator. */
function parseItems(raw: unknown): { items: Item[]; error?: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { items: [], error: 'items must be a non-empty array' };
  const r = validateDoc({ version: 1, title: 'x', pages: [{ items: raw }] });
  if (!r.doc) return { items: [], error: r.errors.map((e) => `${e.path.replace(/^pages\[0\]\./, '')}: ${e.message}`).join('; ') };
  return { items: r.doc.pages[0].items };
}

export function outline(doc: ChecklistDoc) {
  const locations = new Map(buildIndex(doc).map((e) => [e.id, e.location]));
  const item = (it: Item): Record<string, unknown> => ({
    id: it.id,
    text: it.text,
    ...(it.type === 'heading' ? { type: 'heading' } : {}),
    ...(it.note ? { note: it.note } : {}),
    ...(it.type === 'task' && it.checked ? { checked: true } : {}),
    ...(locations.get(it.id) ? { location: locations.get(it.id) } : {}),
    ...(it.children.length ? { children: it.children.map(item) } : {}),
  });
  return {
    title: doc.title,
    ...(doc.description ? { description: doc.description } : {}),
    ...(Object.keys(doc.settings ?? {}).length ? { settings: doc.settings } : {}),
    page_count: doc.pages.length,
    pages: doc.pages.map((p, i) => ({ page: i + 1, ...(p.title ? { title: p.title } : {}), items: p.items.map(item) })),
  };
}

function depthOf(doc: ChecklistDoc, id: string): number {
  return tree.locate(doc, id)?.depth ?? 0;
}

// ---------- executor ----------

export function runTool(doc: ChecklistDoc, name: string, args: Args = {}): ToolResult {
  switch (name) {
    case 'get_checklist':
      return ok({ checklist: outline(doc) }, 'Read the checklist', false);

    case 'find_items': {
      const query = str(args.query) ?? '';
      const hits = search(buildIndex(doc), query, 15).map((r) => ({ id: r.entry.id, text: r.entry.text, location: r.entry.location, fuzzy: !r.exact }));
      return ok({ matches: hits }, `Searched for "${query}" (${hits.length} found)`, false);
    }

    case 'replace_checklist': {
      const raw = str(args.checklist_json);
      if (!raw) return fail('checklist_json is required');
      let value: unknown;
      try {
        value = JSON.parse(raw);
      } catch (e) {
        return fail(`checklist_json is not valid JSON: ${e instanceof Error ? e.message : e}`);
      }
      const r = validateDoc(value);
      if (!r.doc) return fail(r.errors.map((e) => `${e.path}: ${e.message}`).join('; '));
      doc.title = r.doc.title;
      doc.description = r.doc.description;
      doc.settings = r.doc.settings;
      doc.pages = r.doc.pages;
      const count = tree.countItems(doc.pages.flatMap((p) => p.items));
      return ok(
        { pages: doc.pages.length, items: count, warnings: r.warnings.map((w) => `${w.path}: ${w.message}`) },
        `Replaced the checklist: "${doc.title}", ${doc.pages.length} page${doc.pages.length === 1 ? '' : 's'}, ${count} items`,
      );
    }

    case 'add_items': {
      const parsed = parseItems(args.items);
      if (parsed.error) return fail(parsed.error);
      const { items } = parsed;
      const parentId = str(args.parent_id);
      const afterId = str(args.after_id);

      if (parentId) {
        const loc = tree.locate(doc, parentId);
        if (!loc) return fail(`no item with id ${parentId}`);
        if (loc.depth + Math.max(...items.map(tree.subtreeHeight)) > MAX_DEPTH) return fail('that would nest deeper than 6 levels');
        const at = afterId ? loc.item.children.findIndex((c) => c.id === afterId) : -1;
        loc.item.children.splice(at === -1 ? loc.item.children.length : at + 1, 0, ...items);
        return ok({ added: items.map((i) => i.id) }, `Added ${items.length} sub-step${items.length === 1 ? '' : 's'} under "${loc.item.text}"`);
      }
      if (afterId) {
        const loc = tree.locate(doc, afterId);
        if (!loc) return fail(`no item with id ${afterId}`);
        if (loc.depth - 1 + Math.max(...items.map(tree.subtreeHeight)) > MAX_DEPTH) return fail('that would nest deeper than 6 levels');
        loc.siblings.splice(loc.index + 1, 0, ...items);
        return ok({ added: items.map((i) => i.id) }, `Added ${items.length} item${items.length === 1 ? '' : 's'} after "${loc.item.text}"`);
      }
      const page = int(args.page) ?? doc.pages.length;
      if (page < 1 || page > doc.pages.length + 1) return fail(`page must be 1 to ${doc.pages.length + 1}`);
      if (page === doc.pages.length + 1) doc.pages.push(createPage());
      doc.pages[page - 1].items.push(...items);
      return ok({ added: items.map((i) => i.id), page }, `Added ${items.length} item${items.length === 1 ? '' : 's'} to page ${page}`);
    }

    case 'edit_item': {
      const id = str(args.id) ?? '';
      const loc = tree.locate(doc, id);
      if (!loc) return fail(`no item with id ${id}`);
      const it = loc.item;
      const changes: string[] = [];
      if (str(args.text) !== undefined && str(args.text)!.trim()) {
        it.text = str(args.text)!.trim();
        changes.push('text');
      }
      if (str(args.note) !== undefined) {
        it.note = str(args.note)!.trim();
        changes.push('note');
      }
      if (args.type === 'task' || args.type === 'heading') {
        it.type = args.type;
        if (it.type === 'heading') it.checked = false;
        changes.push('type');
      }
      if (typeof args.checked === 'boolean' && it.type === 'task') {
        it.checked = args.checked;
        changes.push(args.checked ? 'ticked' : 'unticked');
      }
      if (!changes.length) return fail('nothing to change');
      return ok({ id }, `Edited "${it.text}" (${changes.join(', ')})`);
    }

    case 'move_item': {
      const id = str(args.id) ?? '';
      const fns = { up: tree.moveUp, down: tree.moveDown, indent: tree.indent, outdent: tree.outdent } as const;
      const dir = str(args.direction) as keyof typeof fns | undefined;
      if (!dir || !(dir in fns)) return fail('direction must be up, down, indent or outdent');
      const text = tree.locate(doc, id)?.item.text;
      if (text === undefined) return fail(`no item with id ${id}`);
      if (!fns[dir](doc, id)) return fail(`cannot move "${text}" ${dir} from where it is`);
      return ok({ id, depth: depthOf(doc, id) }, `Moved "${text}" ${dir}`);
    }

    case 'remove_item': {
      const id = str(args.id) ?? '';
      const r = tree.removeItem(doc, id);
      if (!r) return fail(`no item with id ${id}`);
      return ok({ removed: id }, `Removed "${r.removed.text}"`);
    }

    case 'add_page': {
      const after = int(args.after_page);
      const index = after === undefined ? doc.pages.length : Math.min(Math.max(after, 0), doc.pages.length);
      const page = createPage({ title: str(args.title)?.trim() ?? '' });
      doc.pages.splice(index, 0, page);
      return ok({ page: index + 1 }, `Added page ${index + 1}${page.title ? ` "${page.title}"` : ''}`);
    }

    case 'edit_page': {
      const n = int(args.page);
      if (n === undefined || n < 1 || n > doc.pages.length) return fail(`page must be 1 to ${doc.pages.length}`);
      const page = doc.pages[n - 1];
      if (args.remove === true) {
        tree.removePage(doc, page.id);
        return ok({ removed_page: n }, `Deleted page ${n}`);
      }
      const title = str(args.title);
      if (title === undefined) return fail('give a title or remove=true');
      page.title = title.trim();
      return ok({ page: n }, `Renamed page ${n} to "${page.title}"`);
    }

    case 'split_page': {
      const id = str(args.id) ?? '';
      const text = tree.locate(doc, id)?.item.text;
      if (text === undefined) return fail(`no item with id ${id}`);
      if (!tree.splitPageAt(doc, id)) return fail('only a top-level item that is not first on its page can start a new page');
      return ok({ page_count: doc.pages.length }, `Started a new page at "${text}"`);
    }

    case 'set_info': {
      const title = str(args.title);
      const description = str(args.description);
      if (title === undefined && description === undefined) return fail('give a title or a description');
      if (title !== undefined && title.trim()) doc.title = title.trim();
      if (description !== undefined) doc.description = description.trim();
      return ok({}, 'Updated the title and description');
    }

    case 'set_settings': {
      const { settings, issues } = parseSettings(args);
      if (!Object.keys(settings).length) return fail(issues.map((i) => `${i.key}: ${i.message}`).join('; ') || 'no settings given');
      doc.settings = { ...(doc.settings ?? {}), ...settings };
      return ok({ settings: doc.settings, ignored: issues.map((i) => `${i.key}: ${i.message}`) }, `Changed settings: ${Object.keys(settings).join(', ')}`);
    }

    default:
      return fail(`unknown tool ${name}`);
  }
}
