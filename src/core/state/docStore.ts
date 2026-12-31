/**
 * Where checklists are saved. IndexedDB when available, else localStorage (old format).
 *
 * The app's store stays synchronous: `load()` reads every doc into an in-memory cache
 * once at startup; reads come from the cache; writes update the cache and persist to
 * IndexedDB in the background (one at a time, in order). Because IndexedDB writes may
 * not finish when the tab closes, `backupPending()` writes the latest unsaved doc to
 * localStorage synchronously on pagehide; the next `load()` restores it.
 *
 * Migration: the first time IndexedDB is used, docs/index from localStorage
 * (checkl:v1:index, checkl:v1:doc:<id>) are copied in. The old keys are kept for now
 * (one release) as a safety net.
 */
import { dbDelete, dbEntries, dbGet, dbPut } from './db';
import { KEYS, readJson, readString, remove, writeJson, writeString } from './storage';

export interface IndexEntry {
  id: string;
  title: string;
  updatedAt: number;
  /** 'table' for v2 table checklists; missing = list */
  kind?: 'list' | 'table';
}

const PENDING_KEY = 'checkl:v1:pending';
const MIGRATED_FLAG = 'migratedFromLocalStorage';

type Backend = 'idb' | 'local';

export class DocStore {
  backend: Backend = 'local';
  private docs = new Map<string, string>();
  private index: IndexEntry[] = [];
  private queue: Promise<void> = Promise.resolve();
  onError: (e: unknown) => void = () => {};

  async load(): Promise<void> {
    try {
      await dbGet('meta', 'probe');
      this.backend = 'idb';
    } catch {
      this.backend = 'local';
    }

    if (this.backend === 'idb') {
      if (!(await dbGet<boolean>('meta', MIGRATED_FLAG))) await this.migrateFromLocalStorage();
      this.index = ((await dbGet<IndexEntry[]>('meta', 'index')) ?? []).filter((e) => e && typeof e.id === 'string');
      for (const [id, snap] of await dbEntries<string>('docs')) if (typeof snap === 'string') this.docs.set(id, snap);
    } else {
      this.index = (readJson<IndexEntry[]>(KEYS.index) ?? []).filter((e) => e && typeof e.id === 'string');
      for (const e of this.index) {
        const snap = readString(KEYS.doc(e.id));
        if (snap !== null) this.docs.set(e.id, snap);
      }
    }

    // A save that did not reach IndexedDB before the tab closed.
    const pending = readJson<{ id: string; snap: string }>(PENDING_KEY);
    if (pending && typeof pending.id === 'string' && typeof pending.snap === 'string' && this.index.some((e) => e.id === pending.id)) {
      this.putDoc(pending.id, pending.snap);
    }
    remove(PENDING_KEY);
  }

  private async migrateFromLocalStorage() {
    const index = (readJson<IndexEntry[]>(KEYS.index) ?? []).filter((e) => e && typeof e.id === 'string');
    for (const e of index) {
      const snap = readString(KEYS.doc(e.id));
      if (snap !== null) await dbPut('docs', e.id, snap);
    }
    await dbPut('meta', 'index', index);
    await dbPut('meta', MIGRATED_FLAG, true);
  }

  private persist(job: () => Promise<void>) {
    this.queue = this.queue.then(job).catch((e) => this.onError(e));
  }

  /** Wait for every queued write (tests, and before risky operations). */
  flushed(): Promise<void> {
    return this.queue;
  }

  // ---- index ----

  getIndex(): IndexEntry[] {
    return this.index.map((e) => ({ ...e }));
  }

  setIndex(index: IndexEntry[]): boolean {
    this.index = index.map((e) => ({ ...e }));
    if (this.backend === 'local') return writeJson(KEYS.index, this.index);
    const copy = this.getIndex();
    this.persist(() => dbPut('meta', 'index', copy));
    return true;
  }

  // ---- docs ----

  getDoc(id: string): string | null {
    return this.docs.get(id) ?? null;
  }

  putDoc(id: string, snap: string): boolean {
    this.docs.set(id, snap);
    if (this.backend === 'local') return writeString(KEYS.doc(id), snap);
    this.persist(() => dbPut('docs', id, snap));
    return true;
  }

  deleteDoc(id: string): void {
    this.docs.delete(id);
    if (this.backend === 'local') remove(KEYS.doc(id));
    else this.persist(() => dbDelete('docs', id));
  }

  /** Synchronous safety copy for pagehide (IndexedDB writes may not finish). */
  backupPending(id: string, snap: string): void {
    if (this.backend === 'idb') writeJson(PENDING_KEY, { id, snap });
  }

  clearPending(): void {
    remove(PENDING_KEY);
  }
}

export const docStore = new DocStore();
