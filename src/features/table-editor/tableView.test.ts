import { describe, expect, it } from 'vitest';
import { createRow } from '$core/model/v2/factory';
import { flattenRows, resolveNumbering } from './tableView';

const rows = [
  createRow({ kind: 'section', text: 'A' }),
  createRow({ text: 'one', children: [createRow({ text: 'one-a' }), createRow({ text: 'one-b', children: [createRow({ text: 'deep' })] })] }),
  createRow({ text: 'two' }),
  createRow({ kind: 'section', text: 'B' }),
  createRow({ text: 'three' }),
];

describe('flattenRows', () => {
  it('lists rows in reading order with depth', () => {
    const lines = flattenRows(rows, 'none');
    expect(lines.map((l) => `${l.depth}:${l.row.text}`)).toEqual(['1:A', '1:one', '2:one-a', '2:one-b', '3:deep', '1:two', '1:B', '1:three']);
    expect(lines.every((l) => l.step === '')).toBe(true);
  });

  it('numbers tasks per style and restarts after a section', () => {
    expect(flattenRows(rows, '1.1').map((l) => l.step)).toEqual(['', '1', '1.1', '1.2', '1.2.1', '2', '', '1']);
    expect(flattenRows(rows, '1a').map((l) => l.step)).toEqual(['', '1', 'a', 'b', 'i', '2', '', '1']);
    expect(flattenRows(rows, '1').map((l) => l.step)).toEqual(['', '1', '1', '2', '1', '2', '', '1']);
  });

  it('inherit follows the Step numbers setting', () => {
    expect(resolveNumbering('inherit', { numbering: 'steps' })).toBe('1.1');
    expect(resolveNumbering('inherit', { numbering: 'none' })).toBe('none');
    expect(resolveNumbering('1a', { numbering: 'none' })).toBe('1a');
  });
});
