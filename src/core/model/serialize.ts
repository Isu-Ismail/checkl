/**
 * In-memory doc -> clean JSON format. Strips ids and default values so exported
 * files stay small and stable (and match what the Gemini prompt asks for).
 */
import type { ChecklistDoc, ChecklistJson, Item, ItemJson, PageJson } from './types';

export interface SerializeOptions {
  /** Keep `checked: true` flags. Off = a blank template. Default true. */
  includeProgress?: boolean;
}

function itemToJson(item: Item, includeProgress: boolean): ItemJson {
  const out: ItemJson = { text: item.text };
  if (item.type !== 'task') out.type = item.type;
  if (item.note) out.note = item.note;
  if (includeProgress && item.checked && item.type === 'task') out.checked = true;
  if (item.children.length > 0) {
    out.children = item.children.map((c) => itemToJson(c, includeProgress));
  }
  return out;
}

export function toExportJson(doc: ChecklistDoc, options: SerializeOptions = {}): ChecklistJson {
  const includeProgress = options.includeProgress ?? true;
  // Key order is the order people read the file in: title, description, settings, pages.
  const out: ChecklistJson = { version: doc.version, title: doc.title } as ChecklistJson;
  if (doc.description) out.description = doc.description;
  if (doc.settings && Object.keys(doc.settings).length > 0) out.settings = { ...doc.settings };
  out.pages = doc.pages.map((page) => {
    const p: PageJson = { items: page.items.map((i) => itemToJson(i, includeProgress)) };
    if (page.title) return { title: page.title, ...p };
    return p;
  });
  return out;
}

export function stringifyDoc(doc: ChecklistDoc, options: SerializeOptions = {}): string {
  return JSON.stringify(toExportJson(doc, options), null, 2);
}
