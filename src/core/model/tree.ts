/**
 * Tree operations on a ChecklistDoc. They mutate the doc in place (the doc is a
 * Svelte `$state` proxy in the app, a plain object in tests) and return what the
 * UI needs next, usually the id to focus. Each returns null/false when the move
 * is not possible, so callers can ignore no-ops.
 */
import { MAX_DEPTH, createItem, createPage, type ChecklistDoc, type Item, type Page } from './types';

export interface Location {
  item: Item;
  page: Page;
  pageIndex: number;
  /** null for a top-level item of the page */
  parent: Item | null;
  /** the array that holds the item (page.items or parent.children) */
  siblings: Item[];
  index: number;
  /** 1 for top-level items */
  depth: number;
}

export function locate(doc: ChecklistDoc, id: string): Location | null {
  for (let pageIndex = 0; pageIndex < doc.pages.length; pageIndex++) {
    const page = doc.pages[pageIndex];
    const found = search(page.items, null, 1);
    if (found) return { ...found, page, pageIndex };
  }
  return null;

  function search(
    siblings: Item[],
    parent: Item | null,
    depth: number,
  ): Omit<Location, 'page' | 'pageIndex'> | null {
    for (let index = 0; index < siblings.length; index++) {
      const item = siblings[index];
      if (item.id === id) return { item, parent, siblings, index, depth };
      const deeper = search(item.children, item, depth + 1);
      if (deeper) return deeper;
    }
    return null;
  }
}

/** Item ids in reading order (depth-first), across all pages. */
export function visibleOrder(doc: ChecklistDoc): string[] {
  const out: string[] = [];
  const walk = (items: Item[]) => {
    for (const item of items) {
      out.push(item.id);
      walk(item.children);
    }
  };
  for (const page of doc.pages) walk(page.items);
  return out;
}

/** Number of levels in an item's subtree (1 for a leaf). */
export function subtreeHeight(item: Item): number {
  let max = 0;
  for (const child of item.children) max = Math.max(max, subtreeHeight(child));
  return 1 + max;
}

export function findPage(doc: ChecklistDoc, pageId: string): { page: Page; index: number } | null {
  const index = doc.pages.findIndex((p) => p.id === pageId);
  return index === -1 ? null : { page: doc.pages[index], index };
}

// ---- items ----

export function insertAfter(doc: ChecklistDoc, id: string, item: Item = createItem()): Item | null {
  const loc = locate(doc, id);
  if (!loc) return null;
  loc.siblings.splice(loc.index + 1, 0, item);
  return item;
}

export function addChild(doc: ChecklistDoc, id: string, item: Item = createItem()): Item | null {
  const loc = locate(doc, id);
  if (!loc || loc.depth >= MAX_DEPTH) return null;
  loc.item.children.push(item);
  return item;
}

export function appendToPage(doc: ChecklistDoc, pageId: string, item: Item = createItem()): Item | null {
  const found = findPage(doc, pageId);
  if (!found) return null;
  found.page.items.push(item);
  return item;
}

/** Remove an item and its subtree. Returns the id that should get focus next. */
export function removeItem(doc: ChecklistDoc, id: string): { removed: Item; focusId: string | null } | null {
  const loc = locate(doc, id);
  if (!loc) return null;

  const order = visibleOrder(doc);
  const at = order.indexOf(id);
  const subtreeSize = countItems([loc.item]);
  const focusId = order[at - 1] ?? order[at + subtreeSize] ?? null;

  loc.siblings.splice(loc.index, 1);
  return { removed: loc.item, focusId };
}

/** Make the item the last child of its previous sibling. */
export function indent(doc: ChecklistDoc, id: string): boolean {
  const loc = locate(doc, id);
  if (!loc || loc.index === 0) return false;
  if (loc.depth + subtreeHeight(loc.item) > MAX_DEPTH) return false;
  const prev = loc.siblings[loc.index - 1];
  loc.siblings.splice(loc.index, 1);
  prev.children.push(loc.item);
  return true;
}

/** Move the item out of its parent, right after the parent. Later siblings stay with the parent. */
export function outdent(doc: ChecklistDoc, id: string): boolean {
  const loc = locate(doc, id);
  if (!loc || !loc.parent) return false;
  const parentLoc = locate(doc, loc.parent.id);
  if (!parentLoc) return false;
  loc.siblings.splice(loc.index, 1);
  parentLoc.siblings.splice(parentLoc.index + 1, 0, loc.item);
  return true;
}

/** Swap with the previous sibling. A top-level first item moves to the end of the previous page. */
export function moveUp(doc: ChecklistDoc, id: string): boolean {
  const loc = locate(doc, id);
  if (!loc) return false;
  if (loc.index > 0) {
    swap(loc.siblings, loc.index, loc.index - 1);
    return true;
  }
  if (!loc.parent && loc.pageIndex > 0) {
    loc.siblings.splice(loc.index, 1);
    doc.pages[loc.pageIndex - 1].items.push(loc.item);
    return true;
  }
  return false;
}

/** Swap with the next sibling. A top-level last item moves to the start of the next page. */
export function moveDown(doc: ChecklistDoc, id: string): boolean {
  const loc = locate(doc, id);
  if (!loc) return false;
  if (loc.index < loc.siblings.length - 1) {
    swap(loc.siblings, loc.index, loc.index + 1);
    return true;
  }
  if (!loc.parent && loc.pageIndex < doc.pages.length - 1) {
    loc.siblings.splice(loc.index, 1);
    doc.pages[loc.pageIndex + 1].items.unshift(loc.item);
    return true;
  }
  return false;
}

export function canSplitAt(doc: ChecklistDoc, id: string): boolean {
  const loc = locate(doc, id);
  return !!loc && !loc.parent && loc.index > 0;
}

/**
 * "End the page here": this top-level item and every item after it on the
 * same page move to a new page inserted right after the current one.
 */
export function splitPageAt(doc: ChecklistDoc, id: string): Page | null {
  const loc = locate(doc, id);
  if (!loc || loc.parent || loc.index === 0) return null;
  const moved = loc.page.items.splice(loc.index);
  const page = createPage({ items: moved });
  doc.pages.splice(loc.pageIndex + 1, 0, page);
  return page;
}

export function toggleHeading(doc: ChecklistDoc, id: string): boolean {
  const loc = locate(doc, id);
  if (!loc) return false;
  loc.item.type = loc.item.type === 'heading' ? 'task' : 'heading';
  if (loc.item.type === 'heading') loc.item.checked = false;
  return true;
}

// ---- pages ----

/** Add a page (with one empty item) after `afterIndex`, or at the end. */
export function addPage(doc: ChecklistDoc, afterIndex = doc.pages.length - 1): Page {
  const page = createPage({ items: [createItem()] });
  doc.pages.splice(afterIndex + 1, 0, page);
  return page;
}

/** Remove a page. The last remaining page is replaced by an empty one instead. */
export function removePage(doc: ChecklistDoc, pageId: string): { removed: Page; index: number } | null {
  const found = findPage(doc, pageId);
  if (!found) return null;
  doc.pages.splice(found.index, 1);
  if (doc.pages.length === 0) doc.pages.push(createPage({ items: [createItem()] }));
  return { removed: found.page, index: found.index };
}

export function movePage(doc: ChecklistDoc, pageId: string, direction: -1 | 1): boolean {
  const found = findPage(doc, pageId);
  if (!found) return false;
  const target = found.index + direction;
  if (target < 0 || target >= doc.pages.length) return false;
  swap(doc.pages, found.index, target);
  return true;
}

/** Append this page's items to the previous page and remove this page (undo a page break). */
export function mergeWithPrevious(doc: ChecklistDoc, pageId: string): boolean {
  const found = findPage(doc, pageId);
  if (!found || found.index === 0) return false;
  const prev = doc.pages[found.index - 1];
  prev.items.push(...found.page.items);
  doc.pages.splice(found.index, 1);
  return true;
}

// ---- stats ----

export interface Progress {
  done: number;
  total: number;
}

/** Count tasks (headings excluded), recursively. */
export function progressOf(items: Item[]): Progress {
  let done = 0;
  let total = 0;
  const walk = (list: Item[]) => {
    for (const item of list) {
      if (item.type === 'task') {
        total++;
        if (item.checked) done++;
      }
      walk(item.children);
    }
  };
  walk(items);
  return { done, total };
}

export function docProgress(doc: ChecklistDoc): Progress {
  return progressOf(doc.pages.flatMap((p) => p.items));
}

export function countItems(items: Item[]): number {
  let n = 0;
  for (const item of items) n += 1 + countItems(item.children);
  return n;
}

function swap<T>(arr: T[], a: number, b: number) {
  const tmp = arr[a];
  arr[a] = arr[b];
  arr[b] = tmp;
}

/** True when this item (if it is a task) and every task below it are done. */
export function isSubtreeDone(item: Item): boolean {
  return (item.type !== 'task' || item.checked) && item.children.every(isSubtreeDone);
}
