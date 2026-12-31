/**
 * Minimal IndexedDB wrapper (no dependency). Database "checkl", version 1:
 *   docs    key = doc id      value = doc JSON string
 *   assets  key = asset id    value = { id, mime, w, h, name, blob }
 *   meta    key = string      value = anything (library index, migration flags)
 * Every call returns a promise; callers treat failures as "storage unavailable".
 */

export const DB_NAME = 'checkl';
export const DB_VERSION = 1;
export type StoreName = 'docs' | 'assets' | 'meta';

export interface AssetRecord {
  id: string;
  mime: string;
  w: number;
  h: number;
  name: string;
  blob: Blob;
}

let opening: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB is not available'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ['docs', 'assets', 'meta'] as StoreName[]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB is blocked by another tab'));
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

/** Test helper: forget the cached connection. */
export function resetDbConnection() {
  opening = null;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const db = await openDb();
  return db.transaction(name, mode).objectStore(name);
}

export async function dbGet<T>(name: StoreName, key: string): Promise<T | undefined> {
  return wrap((await store(name, 'readonly')).get(key)) as Promise<T | undefined>;
}

export async function dbPut(name: StoreName, key: string, value: unknown): Promise<void> {
  await wrap((await store(name, 'readwrite')).put(value, key));
}

export async function dbDelete(name: StoreName, key: string): Promise<void> {
  await wrap((await store(name, 'readwrite')).delete(key));
}

export async function dbKeys(name: StoreName): Promise<string[]> {
  return (await wrap((await store(name, 'readonly')).getAllKeys())).map(String);
}

/** All entries of a store as [key, value] pairs. */
export async function dbEntries<T>(name: StoreName): Promise<[string, T][]> {
  const s = await store(name, 'readonly');
  const [keys, values] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]);
  return keys.map((k, i) => [String(k), values[i] as T]);
}
