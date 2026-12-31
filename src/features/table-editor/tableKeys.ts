/**
 * Keyboard map for table checklists: which action a key press in a table cell means.
 * Pure (no DOM), so it is unit-tested; TableBlock.svelte runs the action.
 *
 * Structure keys (Edit mode only):
 *   Enter              new row below            (main text / section / note cell)
 *   Shift+Enter        new sub-row              (main text of a task)
 *   Ctrl+Shift+Enter   new row above
 *   Tab / Shift+Tab    indent / outdent         (main text cell; other cells: next / previous cell)
 *   Ctrl+] / Ctrl+[    indent / outdent         (any cell)
 *   Alt+←/→            outdent / indent
 *   Alt+↑/↓            move the row up / down
 *   Ctrl+D             duplicate the row (with its sub-rows)
 *   Ctrl+Shift+Backspace  delete the row; Backspace in an empty main cell too
 *   Ctrl+Shift+1/2/3   make it a task / section / note row
 * Both modes:
 *   Ctrl+Enter         mark the row done / not done (checkbox, else status, else first choice)
 *   ↑/↓                same column in the row above / below (Enter in an answer cell: below)
 *   ←/→                previous / next cell when the caret is at the edge of the text
 *   PgUp/PgDn, Ctrl+Home/End   first / last row
 *   Esc                leave the cell
 * Ctrl+Tab cannot be used: browsers keep it for switching tabs.
 */

export type Control = 'text' | 'number' | 'date' | 'select' | 'check' | 'button';

export interface KeyInput {
  key: string;
  code?: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
}

export interface CellContext {
  editable: boolean;
  /** the main text cell of a task, or the text of a section / note row */
  main: boolean;
  rowKind: 'task' | 'section' | 'note';
  control: Control;
  caretAtStart: boolean;
  caretAtEnd: boolean;
  /** row text is empty and it has no sub-rows */
  emptyLeaf: boolean;
}

export type TableKeyAction =
  | 'markDone'
  | 'addAbove'
  | 'addBelow'
  | 'addChild'
  | 'indent'
  | 'outdent'
  | 'moveUp'
  | 'moveDown'
  | 'duplicate'
  | 'delete'
  | 'kindTask'
  | 'kindSection'
  | 'kindNote'
  | 'navUp'
  | 'navDown'
  | 'navFirst'
  | 'navLast'
  | 'navLeft'
  | 'navRight'
  | 'blur';

const KIND_BY_CODE: Record<string, TableKeyAction> = { Digit1: 'kindTask', Digit2: 'kindSection', Digit3: 'kindNote' };

export function tableKeyAction(k: KeyInput, c: CellContext): TableKeyAction | null {
  const { key, ctrl, shift, alt } = k;
  const plain = !ctrl && !shift && !alt;

  if (ctrl && !shift && !alt && key === 'Enter') return 'markDone';

  if (c.editable) {
    if (ctrl && shift && key === 'Enter') return 'addAbove';
    if (ctrl && !alt && (key === ']' || k.code === 'BracketRight')) return 'indent';
    if (ctrl && !alt && (key === '[' || k.code === 'BracketLeft')) return 'outdent';
    if (ctrl && !shift && !alt && key.toLowerCase() === 'd') return 'duplicate';
    if (ctrl && shift && key === 'Backspace') return 'delete';
    if (ctrl && shift && k.code && KIND_BY_CODE[k.code]) return KIND_BY_CODE[k.code];
    if (alt && !ctrl) {
      if (key === 'ArrowUp') return 'moveUp';
      if (key === 'ArrowDown') return 'moveDown';
      if (key === 'ArrowLeft') return 'outdent';
      if (key === 'ArrowRight') return 'indent';
    }
    if (c.main) {
      if (key === 'Enter' && plain) return 'addBelow';
      if (key === 'Enter' && shift && !ctrl && !alt) return c.rowKind === 'task' ? 'addChild' : 'addBelow';
      if (key === 'Tab' && !ctrl && !alt) return shift ? 'outdent' : 'indent';
      if (key === 'Backspace' && plain && c.emptyLeaf) return 'delete';
    }
  }

  if (ctrl && !alt && key === 'Home') return 'navFirst';
  if (ctrl && !alt && key === 'End') return 'navLast';
  if (!plain) return null;

  const vertical = c.control !== 'select' && c.control !== 'number';
  switch (key) {
    case 'ArrowUp':
      return vertical ? 'navUp' : null;
    case 'ArrowDown':
      return vertical ? 'navDown' : null;
    case 'Enter':
      // answer cells: Enter goes down, like a spreadsheet (buttons and boxes keep Enter)
      return c.control === 'text' || c.control === 'number' || c.control === 'date' ? 'navDown' : null;
    case 'PageUp':
      return 'navFirst';
    case 'PageDown':
      return 'navLast';
    case 'ArrowLeft':
      if (c.control === 'select') return null;
      return c.control === 'text' || c.control === 'number' ? (c.caretAtStart ? 'navLeft' : null) : 'navLeft';
    case 'ArrowRight':
      if (c.control === 'select') return null;
      return c.control === 'text' || c.control === 'number' ? (c.caretAtEnd ? 'navRight' : null) : 'navRight';
    case 'Escape':
      return 'blur';
    default:
      return null;
  }
}
