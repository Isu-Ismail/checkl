/**
 * Checklist data model.
 *
 * Two shapes exist:
 * - The JSON format (`*Json` types): what users import/export and what Gemini generates.
 *   Most fields are optional there.
 * - The in-memory shape (`ChecklistDoc`, `Page`, `Item`): fully normalized, every field
 *   present, plus a generated `id` on pages and items for keyed rendering and tree operations.
 *
 * `validate.ts` turns the JSON shape into the in-memory shape; `serialize.ts` goes back.
 */

import type { Settings } from './settings';

export const FORMAT_VERSION = 1;

/** Deepest allowed nesting. Depth 1 = top-level item of a page. */
export const MAX_DEPTH = 6;

export type ItemType = 'task' | 'heading';

export interface Item {
  id: string;
  text: string;
  type: ItemType;
  note: string;
  checked: boolean;
  children: Item[];
}

export interface Page {
  id: string;
  title: string;
  items: Item[];
}

export interface ChecklistDoc {
  version: typeof FORMAT_VERSION;
  title: string;
  description: string;
  /** Display settings saved with this checklist; they override the browser defaults. */
  settings: Partial<Settings>;
  pages: Page[];
}

// ---- JSON (import/export) format ----

export interface ItemJson {
  text: string;
  type?: ItemType;
  note?: string;
  checked?: boolean;
  children?: ItemJson[];
}

export interface PageJson {
  title?: string;
  items: ItemJson[];
}

export interface ChecklistJson {
  version: typeof FORMAT_VERSION;
  title: string;
  description?: string;
  settings?: Partial<Settings>;
  pages: PageJson[];
}

// ---- ids ----

let counter = 0;

/** Short unique id. Works on plain http too (crypto.randomUUID needs a secure context). */
export function newId(): string {
  counter = (counter + 1) % 1_000_000;
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + counter.toString(36);
}

export function createItem(partial: Partial<Omit<Item, 'id'>> = {}): Item {
  return {
    id: newId(),
    text: partial.text ?? '',
    type: partial.type ?? 'task',
    note: partial.note ?? '',
    checked: partial.checked ?? false,
    children: partial.children ?? [],
  };
}

export function createPage(partial: Partial<Omit<Page, 'id'>> = {}): Page {
  return {
    id: newId(),
    title: partial.title ?? '',
    items: partial.items ?? [],
  };
}

export function createDoc(partial: Partial<ChecklistDoc> = {}): ChecklistDoc {
  return {
    version: FORMAT_VERSION,
    title: partial.title ?? 'Untitled checklist',
    description: partial.description ?? '',
    settings: partial.settings ?? {},
    pages: partial.pages ?? [createPage({ items: [createItem()] })],
  };
}
