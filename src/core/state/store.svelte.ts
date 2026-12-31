/**
 * App state: the open checklist, the local library, undo/redo and toasts.
 *
 * The doc is a deep `$state` proxy. Components bind straight to its fields for
 * text edits; structural changes go through the methods here (wrapped in `act`
 * so each one is its own undo step). One root effect watches the whole doc and
 * handles autosave and undo history.
 */
import { tick, untrack } from 'svelte';
import * as tree from '../model/tree';
import { createDoc, createItem, newId, type ChecklistDoc } from '../model/types';
import { reviveDoc } from '../model/validate';
import type { DocV2 } from '../model/v2/types';
import { createDocV2 } from '../model/v2/factory';
import { v1ToV2 } from '../model/v2/migrate';
import { KEYS, readString, writeString } from './storage';
import { docStore } from './docStore';
import { welcomeDoc } from './welcome';
import { ui } from './ui.svelte';

/** 'list' = the v1 tree editor; 'table' = a v2 table checklist (features/table-editor). */
export type DocKind = 'list' | 'table';

export interface LibraryEntry {
  id: string;
  title: string;
  updatedAt: number;
  /** missing = 'list' (entries saved before tables existed) */
  kind?: DocKind;
}

/** Stored table docs are in-memory DocV2 snapshots (ids kept), so only a shape check. */
function reviveTable(value: unknown): DocV2 | null {
  const v = value as Partial<DocV2> | null;
  return v && typeof v === 'object' && v.version === 2 && Array.isArray(v.blocks) ? (v as DocV2) : null;
}

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'error';
  actionLabel?: string;
  action?: () => void;
}

const HISTORY_LIMIT = 100;

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
const HISTORY_DEBOUNCE = 400;
const SAVE_DEBOUNCE = 300;

class AppState {
  library = $state<LibraryEntry[]>([]);
  /** null while viewing a shared doc that is not saved yet */
  currentId = $state<string | null>(null);
  doc = $state<ChecklistDoc>(createDoc());
  /** which editor the open entry uses; `doc` (list) or `table` (table) holds its content */
  kind = $state<DocKind>('list');
  table = $state<DocV2>(createDocV2());
  mode = $state<'local' | 'shared'>('local');
  toasts = $state<Toast[]>([]);
  canUndo = $state(false);
  canRedo = $state(false);
  storageOk = $state(true);

  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private committed = '';
  private pending: string | null = null;
  private historyTimer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingSave: { id: string; snap: string } | null = null;
  private toastSeq = 0;
  private started = false;

  // ---------- startup ----------

  /** Load saved checklists (IndexedDB, or localStorage as fallback) and start autosave. */
  async init() {
    if (this.started) return;
    this.started = true;

    docStore.onError = () => this.storageFailed();
    try {
      await docStore.load();
    } catch {
      this.storageFailed();
    }
    this.library = docStore.getIndex();

    const lastId = readString(KEYS.current);
    const opened =
      (lastId && this.library.some((e) => e.id === lastId) && this.loadLocal(lastId)) ||
      this.library.some((e) => this.loadLocal(e.id));

    if (!opened) {
      this.createEntry(welcomeDoc());
    }

    $effect.root(() => {
      $effect(() => {
        const snap = this.snapshot();
        const id = this.currentId;
        const mode = this.mode;
        untrack(() => {
          this.scheduleHistory(snap);
          if (mode === 'local' && id) this.scheduleSave(id, snap);
        });
      });
    });

    // IndexedDB writes may not finish while the tab closes: keep a synchronous copy too.
    const onHide = () => {
      this.flushSave();
      if (this.mode === 'local' && this.currentId) docStore.backupPending(this.currentId, this.snapshot());
    };
    addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') onHide();
    });
  }

  // ---------- library ----------

  /** JSON of whatever the open entry is (list doc or table doc). */
  snapshot(): string {
    return this.kind === 'table' ? JSON.stringify(this.table) : JSON.stringify(this.doc);
  }

  /** Put a snapshot back into the open entry (undo/redo). */
  private restore(snap: string) {
    if (this.kind === 'table') this.table = JSON.parse(snap);
    else this.doc = JSON.parse(snap);
  }

  /** Make `content` the open doc, choosing the editor by its type. */
  private show(content: ChecklistDoc | DocV2) {
    if ('blocks' in content) {
      this.table = content;
      this.kind = 'table';
    } else {
      this.doc = content;
      this.kind = 'list';
    }
  }

  private parseStored(raw: string | null): ChecklistDoc | DocV2 | null {
    if (raw === null) return null;
    const value = safeParse(raw);
    return reviveTable(value) ?? reviveDoc(value);
  }

  private loadLocal(id: string): boolean {
    const doc = this.parseStored(docStore.getDoc(id));
    if (!doc) return false;
    this.currentId = id;
    this.mode = 'local';
    this.show(doc);
    this.resetHistory();
    writeString(KEYS.current, id);
    return true;
  }

  private writeIndex() {
    if (!docStore.setIndex(this.library)) this.storageFailed();
  }

  private storageFailed() {
    if (this.storageOk) {
      this.storageOk = false;
      this.toast('Could not save to this browser (storage is blocked or full). Export a JSON copy to keep your work.', {
        tone: 'error',
      });
    }
  }

  /** Store a doc (list or table) as a new library entry and open it. */
  private createEntry(doc: ChecklistDoc | DocV2): string {
    this.flushSave();
    const id = newId();
    const kind: DocKind = 'blocks' in doc ? 'table' : 'list';
    if (!docStore.putDoc(id, JSON.stringify(doc))) this.storageFailed();
    this.library = [{ id, title: doc.title, updatedAt: Date.now(), ...(kind === 'table' ? { kind } : {}) }, ...this.library];
    this.writeIndex();
    this.currentId = id;
    this.mode = 'local';
    this.show(doc);
    this.resetHistory();
    writeString(KEYS.current, id);
    return id;
  }

  open(id: string) {
    if (id === this.currentId && this.mode === 'local') return;
    this.flushSave();
    if (this.mode === 'shared') this.clearHash();
    if (!this.loadLocal(id)) {
      this.toast('That checklist could not be read and was removed from the list.', { tone: 'error' });
      this.library = this.library.filter((e) => e.id !== id);
      this.writeIndex();
    }
  }

  newChecklist() {
    if (this.mode === 'shared') this.clearHash();
    const doc = createDoc();
    this.createEntry(doc);
    ui.setMode('edit');
    void this.focusItem(doc.pages[0].items[0].id);
  }

  /** New table checklist (Task + Done columns to start). */
  newTable(doc: DocV2 = createDocV2({ title: 'Untitled table' })) {
    if (this.mode === 'shared') this.clearHash();
    this.createEntry(doc);
    ui.setMode('edit');
  }

  /** Copy the open list checklist into a new table checklist (the list stays as it is). */
  copyAsTable() {
    if (this.kind !== 'list') return;
    const copy = v1ToV2(JSON.parse(JSON.stringify($state.snapshot(this.doc))) as ChecklistDoc);
    copy.title = `${copy.title || 'Untitled'} (table)`;
    this.createEntry(copy);
    this.toast(`Made a table copy: "${copy.title}".`);
  }

  importDoc(doc: ChecklistDoc | DocV2) {
    if (this.mode === 'shared') this.clearHash();
    this.createEntry(doc);
    this.toast(`Imported "${doc.title}".`);
  }

  duplicate(id: string) {
    this.flushSave();
    const raw = id === this.currentId && this.mode === 'local' ? this.snapshot() : docStore.getDoc(id);
    const copy = this.parseStored(raw);
    if (!copy) return;
    copy.title = `${copy.title || 'Untitled'} (copy)`;
    this.createEntry(copy);
  }

  deleteEntry(id: string) {
    this.flushSave();
    const index = this.library.findIndex((e) => e.id === id);
    if (index === -1) return;
    const entry = this.library[index];
    const raw = docStore.getDoc(id);

    docStore.deleteDoc(id);
    this.library = this.library.filter((e) => e.id !== id);
    this.writeIndex();

    if (id === this.currentId) {
      const next = this.library[0];
      if (!next || !this.loadLocal(next.id)) {
        this.createEntry(createDoc());
      }
    }

    this.toast(`Deleted "${entry.title || 'Untitled'}".`, {
      actionLabel: 'Undo',
      action: () => {
        if (raw !== null) docStore.putDoc(id, raw);
        const lib = [...this.library];
        lib.splice(Math.min(index, lib.length), 0, entry);
        this.library = lib;
        this.writeIndex();
        this.open(id);
      },
    });
  }

  // ---------- shared links ----------

  /** Show a doc that came from a share link. It is not saved until `saveShared`. */
  openShared(doc: ChecklistDoc) {
    this.flushSave();
    this.currentId = null;
    this.mode = 'shared';
    this.show(doc);
    this.resetHistory();
    ui.setMode('view');
  }

  saveShared() {
    if (this.mode !== 'shared') return;
    const doc = $state.snapshot(this.doc) as ChecklistDoc;
    this.clearHash();
    this.createEntry(doc);
    this.toast(`Saved "${doc.title}" to your checklists.`);
  }

  discardShared() {
    if (this.mode !== 'shared') return;
    this.clearHash();
    const fallback = readString(KEYS.current);
    if (!(fallback && this.loadLocal(fallback)) && !this.library.some((e) => this.loadLocal(e.id))) {
      this.createEntry(createDoc());
    }
  }

  clearHash() {
    history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- autosave ----------

  private scheduleSave(id: string, snap: string) {
    this.pendingSave = { id, snap };
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), SAVE_DEBOUNCE);
  }

  flushSave() {
    clearTimeout(this.saveTimer);
    const job = this.pendingSave;
    this.pendingSave = null;
    if (!job) return;
    if (!docStore.putDoc(job.id, job.snap)) {
      this.storageFailed();
      return;
    }
    const title = (JSON.parse(job.snap) as ChecklistDoc).title;
    this.library = this.library.map((e) => (e.id === job.id ? { ...e, title, updatedAt: Date.now() } : e));
    this.writeIndex();
  }

  // ---------- undo / redo ----------

  private resetHistory() {
    clearTimeout(this.historyTimer);
    this.undoStack = [];
    this.redoStack = [];
    this.pending = null;
    this.committed = this.snapshot();
    this.syncHistoryFlags();
  }

  private scheduleHistory(snap: string) {
    if (snap === this.committed) {
      this.pending = null;
      return;
    }
    this.pending = snap;
    clearTimeout(this.historyTimer);
    this.historyTimer = setTimeout(() => this.commitHistory(), HISTORY_DEBOUNCE);
  }

  private commitHistory() {
    clearTimeout(this.historyTimer);
    const snap = this.pending;
    this.pending = null;
    if (snap === null || snap === this.committed) return;
    this.undoStack.push(this.committed);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.committed = snap;
    this.syncHistoryFlags();
  }

  private syncHistoryFlags() {
    this.canUndo = this.undoStack.length > 0;
    this.canRedo = this.redoStack.length > 0;
  }

  undo() {
    this.pending = this.snapshot();
    this.commitHistory();
    const prev = this.undoStack.pop();
    if (prev === undefined) return;
    this.redoStack.push(this.committed);
    this.committed = prev;
    this.restore(prev);
    this.syncHistoryFlags();
  }

  redo() {
    this.pending = this.snapshot();
    this.commitHistory();
    const next = this.redoStack.pop();
    if (next === undefined) return;
    this.undoStack.push(this.committed);
    this.committed = next;
    this.restore(next);
    this.syncHistoryFlags();
  }

  /**
   * Close the current undo step now (instead of after the typing pause). Used around an
   * AI chat turn: checkpoint before, let the tools change the doc, checkpoint after, so
   * the whole turn is one undo step.
   */
  checkpoint() {
    this.pending = this.snapshot();
    this.commitHistory();
  }

  /** Run a structural change as its own undo step. */
  act<T>(fn: (doc: ChecklistDoc) => T): T {
    this.pending = this.snapshot();
    this.commitHistory();
    const result = fn(this.doc);
    this.pending = this.snapshot();
    this.commitHistory();
    return result;
  }

  /** Run a structural change to the open table checklist as its own undo step. */
  actTable<T>(fn: (doc: DocV2) => T): T {
    this.pending = this.snapshot();
    this.commitHistory();
    const result = fn(this.table);
    this.pending = this.snapshot();
    this.commitHistory();
    return result;
  }

  /** Replace the whole table doc (JSON panel edits). */
  replaceTable(doc: DocV2) {
    this.actTable(() => {
      this.table = doc;
    });
  }

  /** Focus a cell input of a table row (`data-cell="<rowId>:<colId>"`). */
  async focusCell(rowId: string | null | undefined, colId: string) {
    if (!rowId) return;
    await tick();
    const el = document.querySelector<HTMLInputElement>(`[data-cell="${CSS.escape(`${rowId}:${colId}`)}"]`);
    el?.focus();
    if (el && 'setSelectionRange' in el && el.type === 'text') el.setSelectionRange(el.value.length, el.value.length);
  }

  /** Replace the whole doc content (JSON panel edits). Keeps the same library entry. */
  replaceDoc(doc: ChecklistDoc) {
    this.act(() => {
      this.doc = doc;
    });
  }

  // ---------- item and page actions ----------

  async focusItem(id: string | null | undefined, where: 'end' | 'start' = 'end') {
    if (!id) return;
    await tick();
    const el = document.querySelector<HTMLInputElement>(`[data-item-input="${CSS.escape(id)}"]`);
    if (!el) return;
    el.focus();
    const pos = where === 'end' ? el.value.length : 0;
    el.setSelectionRange(pos, pos);
  }

  async focusNote(id: string) {
    await tick();
    document.querySelector<HTMLInputElement>(`[data-note-input="${CSS.escape(id)}"]`)?.focus();
  }

  addAfter(id: string) {
    const item = this.act((d) => tree.insertAfter(d, id, createItem()));
    void this.focusItem(item?.id);
  }

  addChild(id: string) {
    const item = this.act((d) => tree.addChild(d, id, createItem()));
    if (!item) this.toast('Maximum nesting depth reached.');
    void this.focusItem(item?.id ?? id);
  }

  addToPage(pageId: string) {
    const item = this.act((d) => tree.appendToPage(d, pageId, createItem()));
    void this.focusItem(item?.id);
  }

  removeItem(id: string, focusNext = true) {
    const result = this.act((d) => tree.removeItem(d, id));
    if (focusNext) void this.focusItem(result?.focusId);
  }

  indent(id: string) {
    if (this.act((d) => tree.indent(d, id))) void this.focusItem(id);
  }

  outdent(id: string) {
    if (this.act((d) => tree.outdent(d, id))) void this.focusItem(id);
  }

  moveUp(id: string) {
    if (this.act((d) => tree.moveUp(d, id))) void this.focusItem(id);
  }

  moveDown(id: string) {
    if (this.act((d) => tree.moveDown(d, id))) void this.focusItem(id);
  }

  toggleHeading(id: string) {
    this.act((d) => tree.toggleHeading(d, id));
    void this.focusItem(id);
  }

  toggleChecked(id: string) {
    this.act((d) => {
      const loc = tree.locate(d, id);
      if (loc && loc.item.type === 'task') loc.item.checked = !loc.item.checked;
    });
  }

  splitPageAt(id: string) {
    const page = this.act((d) => tree.splitPageAt(d, id));
    if (page) {
      this.toast('Started a new page here.');
      void this.focusItem(id);
    }
  }

  addPage(afterIndex?: number) {
    const page = this.act((d) => tree.addPage(d, afterIndex));
    void this.focusItem(page.items[0]?.id);
  }

  removePage(pageId: string) {
    const result = this.act((d) => tree.removePage(d, pageId));
    if (result) {
      this.toast('Page deleted.', { actionLabel: 'Undo', action: () => this.undo() });
    }
  }

  movePage(pageId: string, direction: -1 | 1) {
    this.act((d) => tree.movePage(d, pageId, direction));
  }

  mergeWithPrevious(pageId: string) {
    this.act((d) => tree.mergeWithPrevious(d, pageId));
  }

  /** Focus the first or last line of the whole checklist (keyboard: PgUp/Home, PgDn/End). */
  focusEdge(which: 'first' | 'last') {
    const order = tree.visibleOrder(this.doc);
    void this.focusItem(which === 'first' ? order[0] : order[order.length - 1]);
  }

  /** Move focus to the previous/next item in reading order. */
  focusSibling(id: string, direction: -1 | 1) {
    const order = tree.visibleOrder(this.doc);
    const target = order[order.indexOf(id) + direction];
    void this.focusItem(target);
  }

  // ---------- toasts ----------

  toast(message: string, opts: { tone?: Toast['tone']; actionLabel?: string; action?: () => void } = {}) {
    const id = ++this.toastSeq;
    this.toasts = [...this.toasts.slice(-2), { ...opts, id, message, tone: opts.tone ?? 'info' }];
    setTimeout(() => this.dismissToast(id), opts.action ? 7000 : 4000);
  }

  dismissToast(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }
}

export const app = new AppState();
