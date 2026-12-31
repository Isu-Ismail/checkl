/**
 * localStorage wrapper. Every access is wrapped in try/catch: storage can be
 * blocked (private mode, site data disabled) or full. Callers get null/false
 * instead of an exception and the app keeps working in memory.
 */

const PREFIX = 'checkl:v1:';

export const KEYS = {
  index: `${PREFIX}index`,
  current: `${PREFIX}current`,
  doc: (id: string) => `${PREFIX}doc:${id}`,
};

export function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeString(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
