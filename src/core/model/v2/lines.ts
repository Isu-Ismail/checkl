/**
 * Display order of a table's rows: the row tree flattened into lines with depth and
 * step labels. Shared by the table editor (features/table-editor), the table PDF and
 * the print view (features/export), so numbering is the same everywhere.
 */
import type { Numbering, Row } from './types';
import type { Settings } from '../settings';

export interface Line {
  row: Row;
  /** 1 = top level */
  depth: number;
  /** step label ("3", "2.1", "b"), '' when not numbered */
  step: string;
  parentId: string | null;
  index: number;
  siblingCount: number;
}

type Style = Exclude<Numbering, 'inherit'>;

/** Table numbering, with 'inherit' following Settings -> Step numbers. */
export function resolveNumbering(n: Numbering, settings: Pick<Settings, 'numbering'>): Style {
  if (n !== 'inherit') return n;
  return settings.numbering === 'numbers' ? '1' : settings.numbering === 'steps' ? '1.1' : 'none';
}

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];

function letter(n: number): string {
  let s = '';
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + ((k - 1) % 26)) + s;
  return s;
}

function label(path: number[], style: Style): string {
  const n = path[path.length - 1];
  switch (style) {
    case 'none':
      return '';
    case '1':
      return String(n);
    case '1.1':
      return path.join('.');
    case '1a': {
      const depth = path.length;
      if (depth === 1) return String(n);
      if (depth === 2) return letter(n);
      if (depth === 3) return ROMAN[n - 1] ?? String(n);
      return String(n);
    }
  }
}

/**
 * Display order of the rows. Task rows are numbered per level; section rows are not
 * numbered and restart the top-level count after them (like headings in the list editor).
 */
export function flattenRows(rows: Row[], style: Style): Line[] {
  const out: Line[] = [];
  const walk = (siblings: Row[], depth: number, parentId: string | null, prefix: number[]) => {
    let count = 0;
    siblings.forEach((row, index) => {
      let step = '';
      let path = prefix;
      if (row.kind === 'task') {
        count++;
        path = [...prefix, count];
        step = label(path, style);
      } else if (row.kind === 'section' && depth === 1) count = 0;
      out.push({ row, depth, step, parentId, index, siblingCount: siblings.length });
      walk(row.children, depth + 1, row.id, row.kind === 'task' ? path : prefix);
    });
  };
  walk(rows, 1, null, []);
  return out;
}
