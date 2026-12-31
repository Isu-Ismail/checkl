/**
 * Full-text search over a checklist, with fuzzy matching.
 *
 * `buildIndex(doc)` flattens the doc once into entries that carry their location:
 *   Page = page number, Part = top-level heading on that page (1-based),
 *   Step = task number inside the part, nested as "2.1" for the first sub-step of step 2.
 * The index is cached per doc content (see `getIndex`), so typing a query only scores
 * the cached entries instead of walking the tree again.
 *
 * `search(index, query)` scores every entry. Each query word must match some word in the
 * item text or note: exact > prefix > substring > fuzzy (edit distance). Fuzzy allows
 * 1 edit for words of 3-5 letters and 2 edits for longer words, so "kil" and "gil" find
 * "oil" and "fill".
 */
import type { ChecklistDoc, Item } from './types';

export interface SearchEntry {
  id: string;
  kind: 'task' | 'heading';
  text: string;
  note: string;
  pageIndex: number;
  pageTitle: string;
  /** 1-based number of the top-level heading this item is under; 0 = before any heading */
  part: number;
  partTitle: string;
  /** "2.1" style step path inside the part; '' for headings */
  step: string;
  /** "Page 1 · Part 2 · Step 3.1" */
  location: string;
  /** lower-cased words of text + note, for matching */
  words: string[];
  /** lower-cased text + note */
  haystack: string;
}

export interface SearchResult {
  entry: SearchEntry;
  score: number;
  /** true when every query word was found literally (no fuzzy match needed) */
  exact: boolean;
}

const WORD = /[\p{L}\p{N}]+/gu;

export function tokenize(text: string): string[] {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(WORD) ?? [];
}

function fold(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

export function locationLabel(pageIndex: number, part: number, step: string): string {
  const bits = [`Page ${pageIndex + 1}`];
  if (part > 0) bits.push(`Part ${part}`);
  if (step) bits.push(`Step ${step}`);
  return bits.join(' · ');
}

export function buildIndex(doc: ChecklistDoc): SearchEntry[] {
  const out: SearchEntry[] = [];

  doc.pages.forEach((page, pageIndex) => {
    let part = 0;
    let partTitle = '';
    let topStep = 0;

    const add = (item: Item, step: string) => {
      const kind = item.type === 'heading' ? 'heading' : 'task';
      out.push({
        id: item.id,
        kind,
        text: item.text,
        note: item.note,
        pageIndex,
        pageTitle: page.title,
        part,
        partTitle,
        step,
        location: locationLabel(pageIndex, part, step),
        words: tokenize(`${item.text} ${item.note}`),
        haystack: fold(`${item.text} ${item.note}`),
      });
    };

    /** Number tasks in `items` ("2.1", "2.2"...; "1", "2"... when prefix is ''). Returns how many. */
    const walk = (items: Item[], prefix: string, start = 0): number => {
      let n = start;
      for (const item of items) {
        if (item.type === 'heading') {
          if (item.text.trim()) add(item, '');
          walk(item.children, prefix);
          continue;
        }
        n++;
        const step = prefix ? `${prefix}.${n}` : String(n);
        if (item.text.trim()) add(item, step);
        walk(item.children, step);
      }
      return n;
    };

    for (const item of page.items) {
      if (item.type === 'heading') {
        // A top-level heading starts a new part; numbering restarts.
        part++;
        partTitle = item.text;
        if (item.text.trim()) add(item, '');
        // Tasks nested under the heading are the first steps of that part.
        topStep = walk(item.children, '');
        continue;
      }
      topStep = walk([item], '', topStep);
    }
  });

  return out.filter((e) => e.text.trim() || e.note.trim());
}

// ---- cache ----

let cacheKey = '';
let cacheValue: SearchEntry[] = [];

/** Index for this doc, rebuilt only when the doc content changes. */
export function getIndex(doc: ChecklistDoc): SearchEntry[] {
  const key = JSON.stringify(doc);
  if (key !== cacheKey) {
    cacheKey = key;
    cacheValue = buildIndex(doc);
  }
  return cacheValue;
}

// ---- matching ----

/** Damerau-Levenshtein (optimal string alignment) distance, stopping early above `max`. */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array<number>(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2.splice(0, prev2.length, ...prev);
    prev = cur;
  }
  return prev[b.length];
}

function allowedEdits(term: string): number {
  if (term.length < 3) return 0;
  if (term.length <= 5) return 1;
  return 2;
}

/** Score one query word against an entry: 0 = no match. */
function scoreTerm(term: string, entry: SearchEntry): { score: number; exact: boolean } {
  let best = 0;
  let exact = false;
  for (const word of entry.words) {
    if (word === term) return { score: 10, exact: true };
    if (word.startsWith(term)) {
      best = Math.max(best, 8);
      exact = true;
    } else if (word.includes(term)) {
      best = Math.max(best, 6);
      exact = true;
    }
  }
  if (best === 0 && entry.haystack.includes(term)) {
    best = 5;
    exact = true;
  }
  if (best > 0) return { score: best, exact };

  const max = allowedEdits(term);
  if (max === 0) return { score: 0, exact: false };
  for (const word of entry.words) {
    // Compare with the whole word ("kil" ~ "oil"), and with the start of a longer word
    // ("kil" ~ "fil|l"); a start match ranks a little lower.
    const whole = editDistance(term, word, max);
    if (whole <= max) best = Math.max(best, 4 - whole);
    if (word.length > term.length) {
      const start = editDistance(term, word.slice(0, term.length), max);
      if (start <= max) best = Math.max(best, 3.75 - start);
    }
  }
  return { score: best, exact: false };
}

export function search(index: SearchEntry[], query: string, limit = 30): SearchResult[] {
  const terms = tokenize(query);
  if (terms.length === 0) return [];
  const results: SearchResult[] = [];

  for (const entry of index) {
    let total = 0;
    let exact = true;
    let ok = true;
    for (const term of terms) {
      const s = scoreTerm(term, entry);
      if (s.score <= 0) {
        ok = false;
        break;
      }
      total += s.score;
      exact &&= s.exact;
    }
    if (!ok) continue;
    if (entry.kind === 'heading') total += 0.5; // a matching section title ranks slightly higher
    results.push({ entry, score: total, exact });
  }

  results.sort((a, b) => b.score - a.score || a.entry.pageIndex - b.entry.pageIndex);
  return results.slice(0, limit);
}
