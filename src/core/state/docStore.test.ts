import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { DocStore } from './docStore';
import { resetDbConnection, dbGet } from './db';

// minimal localStorage for node
class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetDbConnection();
  (globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage();
});

describe('DocStore (IndexedDB)', () => {
  it('migrates docs and index from localStorage once, keeping the old keys', async () => {
    localStorage.setItem('checkl:v1:index', JSON.stringify([{ id: 'a', title: 'A', updatedAt: 1 }]));
    localStorage.setItem('checkl:v1:doc:a', '{"title":"A"}');
    const s = new DocStore();
    await s.load();
    expect(s.backend).toBe('idb');
    expect(s.getIndex()).toEqual([{ id: 'a', title: 'A', updatedAt: 1 }]);
    expect(s.getDoc('a')).toBe('{"title":"A"}');
    expect(await dbGet('docs', 'a')).toBe('{"title":"A"}');
    expect(localStorage.getItem('checkl:v1:doc:a')).not.toBeNull();

    // second load: does not migrate again (a changed localStorage is ignored)
    localStorage.setItem('checkl:v1:doc:a', '{"title":"OLD"}');
    resetDbConnection();
    const again = new DocStore();
    await again.load();
    expect(again.getDoc('a')).toBe('{"title":"A"}');
  });

  it('writes in the background and survives a reload', async () => {
    const s = new DocStore();
    await s.load();
    s.putDoc('x', '{"n":1}');
    s.setIndex([{ id: 'x', title: 'X', updatedAt: 2 }]);
    s.putDoc('y', '{"n":2}');
    s.deleteDoc('y');
    await s.flushed();
    resetDbConnection();
    const reloaded = new DocStore();
    await reloaded.load();
    expect(reloaded.getDoc('x')).toBe('{"n":1}');
    expect(reloaded.getDoc('y')).toBeNull();
    expect(reloaded.getIndex()[0].id).toBe('x');
  });

  it('restores the pagehide backup on the next load', async () => {
    const s = new DocStore();
    await s.load();
    s.setIndex([{ id: 'x', title: 'X', updatedAt: 2 }]);
    s.putDoc('x', '{"n":1}');
    await s.flushed();
    s.backupPending('x', '{"n":99}'); // tab closed before this reached IndexedDB
    resetDbConnection();
    const next = new DocStore();
    await next.load();
    expect(next.getDoc('x')).toBe('{"n":99}');
    expect(localStorage.getItem('checkl:v1:pending')).toBeNull();
  });

  it('falls back to localStorage when IndexedDB is unavailable', async () => {
    (globalThis as { indexedDB?: unknown }).indexedDB = undefined;
    resetDbConnection();
    localStorage.setItem('checkl:v1:index', JSON.stringify([{ id: 'a', title: 'A', updatedAt: 1 }]));
    localStorage.setItem('checkl:v1:doc:a', '{"x":1}');
    const s = new DocStore();
    await s.load();
    expect(s.backend).toBe('local');
    expect(s.getDoc('a')).toBe('{"x":1}');
    s.putDoc('a', '{"x":2}');
    expect(localStorage.getItem('checkl:v1:doc:a')).toBe('{"x":2}');
  });
});
