import { describe, expect, it } from 'vitest';
import { tableKeyAction, type CellContext, type KeyInput } from './tableKeys';

const k = (key: string, mods: Partial<KeyInput> = {}): KeyInput => ({ key, ctrl: false, shift: false, alt: false, ...mods });
const main: CellContext = { editable: true, main: true, rowKind: 'task', control: 'text', caretAtStart: false, caretAtEnd: false, emptyLeaf: false };
const answer: CellContext = { ...main, main: false };

describe('tableKeyAction', () => {
  it('structure keys in the main text', () => {
    expect(tableKeyAction(k('Enter'), main)).toBe('addBelow');
    expect(tableKeyAction(k('Enter', { shift: true }), main)).toBe('addChild');
    expect(tableKeyAction(k('Enter', { shift: true }), { ...main, rowKind: 'section' })).toBe('addBelow');
    expect(tableKeyAction(k('Enter', { ctrl: true, shift: true }), main)).toBe('addAbove');
    expect(tableKeyAction(k('Tab'), main)).toBe('indent');
    expect(tableKeyAction(k('Tab', { shift: true }), main)).toBe('outdent');
    expect(tableKeyAction(k('Backspace'), { ...main, emptyLeaf: true })).toBe('delete');
    expect(tableKeyAction(k('Backspace'), main)).toBeNull();
  });

  it('row keys from any cell', () => {
    expect(tableKeyAction(k(']', { ctrl: true }), answer)).toBe('indent');
    expect(tableKeyAction(k('[', { ctrl: true }), answer)).toBe('outdent');
    expect(tableKeyAction(k('d', { ctrl: true }), answer)).toBe('duplicate');
    expect(tableKeyAction(k('Backspace', { ctrl: true, shift: true }), answer)).toBe('delete');
    expect(tableKeyAction(k('@', { ctrl: true, shift: true, code: 'Digit2' }), answer)).toBe('kindSection');
    expect(tableKeyAction(k('ArrowUp', { alt: true }), answer)).toBe('moveUp');
    expect(tableKeyAction(k('Enter', { ctrl: true }), answer)).toBe('markDone');
  });

  it('Tab in an answer cell is left to the browser (next cell)', () => {
    expect(tableKeyAction(k('Tab'), answer)).toBeNull();
  });

  it('View mode: no structure keys, navigation and done still work', () => {
    const view = { ...main, editable: false };
    expect(tableKeyAction(k('Enter'), view)).toBe('navDown');
    expect(tableKeyAction(k('Tab'), view)).toBeNull();
    expect(tableKeyAction(k('d', { ctrl: true }), view)).toBeNull();
    expect(tableKeyAction(k('Enter', { ctrl: true }), view)).toBe('markDone');
  });

  it('navigation respects the control', () => {
    expect(tableKeyAction(k('ArrowDown'), answer)).toBe('navDown');
    expect(tableKeyAction(k('ArrowDown'), { ...answer, control: 'select' })).toBeNull();
    expect(tableKeyAction(k('ArrowUp'), { ...answer, control: 'number' })).toBeNull();
    expect(tableKeyAction(k('ArrowLeft'), answer)).toBeNull();
    expect(tableKeyAction(k('ArrowLeft'), { ...answer, caretAtStart: true })).toBe('navLeft');
    expect(tableKeyAction(k('ArrowRight'), { ...answer, control: 'check' })).toBe('navRight');
    expect(tableKeyAction(k('Enter'), { ...answer, control: 'button' })).toBeNull();
    expect(tableKeyAction(k('PageDown'), answer)).toBe('navLast');
    expect(tableKeyAction(k('Home', { ctrl: true }), answer)).toBe('navFirst');
  });
});
