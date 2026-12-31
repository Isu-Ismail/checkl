/**
 * Pure helpers for showing a table checklist: flatten the row tree into display
 * lines with depth and step numbers, column labels, and palette -> class names.
 * No Svelte here, so it is unit-tested (tableView.test.ts).
 */
import type { Column, ColumnKind, PaletteColor } from '$core/model/v2/types';

export { flattenRows, resolveNumbering, type Line } from '$core/model/v2/lines';

export const KIND_LABELS: Record<ColumnKind, string> = {
  text: 'Text',
  check: 'Checkbox',
  choice: 'Choice (Yes/No/N/A)',
  status: 'Status',
  priority: 'Priority',
  date: 'Date',
  person: 'Person',
  number: 'Number',
};

/** Starter label when a column of this kind is added. */
export const KIND_DEFAULT_LABEL: Record<ColumnKind, string> = {
  text: 'Notes',
  check: 'Done',
  choice: 'Result',
  status: 'Status',
  priority: 'Priority',
  date: 'Date',
  person: 'Owner',
  number: 'Qty',
};

export const KINDS_WITH_OPTIONS: ColumnKind[] = ['choice', 'status', 'priority'];

/** Background class for a row/section color (static strings so Tailwind sees them). */
export const COLOR_CLASS: Record<PaletteColor, string> = {
  none: '',
  lemon: 'bg-lemon-wash',
  mint: 'bg-mint/45',
  blush: 'bg-blush/45',
  lilac: 'bg-lilac/45',
  azure: 'bg-azure/45',
  coral: 'bg-coral/35',
  ink: 'bg-ink text-cream',
};

/** Swatch class for the color picker. */
export const SWATCH_CLASS: Record<PaletteColor, string> = {
  none: 'bg-surface',
  lemon: 'bg-lemon',
  mint: 'bg-mint',
  blush: 'bg-blush',
  lilac: 'bg-lilac',
  azure: 'bg-azure',
  coral: 'bg-coral',
  ink: 'bg-ink',
};

/** Column width style: a % when set, else a sensible minimum by kind. */
export function columnStyle(col: Column): string {
  if (col.width > 0) return `width:${col.width}%`;
  if (col.main) return 'min-width:14rem';
  switch (col.kind) {
    case 'check':
      return 'width:4.5rem';
    case 'choice':
      return col.style === 'dropdown' ? 'min-width:7rem' : `min-width:${Math.max(7, col.options.length * 3.2)}rem`;
    case 'date':
      return 'min-width:9.5rem';
    case 'number':
      return 'min-width:5.5rem';
    default:
      return 'min-width:8rem';
  }
}

/** What the row menu can ask the table to do. */
export type RowAction = 'below' | 'child' | 'up' | 'down' | 'indent' | 'outdent' | 'task' | 'section' | 'note' | 'addNote' | 'delete';
