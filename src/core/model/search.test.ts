import { describe, expect, it } from 'vitest';
import { buildIndex, editDistance, getIndex, search } from './search';
import { validateDoc } from './validate';

const doc = validateDoc({
  version: 1,
  title: 'Car care',
  pages: [
    {
      title: 'Engine',
      items: [
        { text: 'Open the hood' },
        { text: 'Fluids', type: 'heading' },
        { text: 'Check oil level', children: [{ text: 'Wipe dipstick' }, { text: 'Fill if low', note: 'Use 5W-30' }] },
        { text: 'Top up coolant' },
        { text: 'Tyres', type: 'heading' },
        { text: 'Check pressure' },
      ],
    },
    { items: [{ text: 'Wash the car' }] },
  ],
}).doc!;

const loc = (text: string) => buildIndex(doc).find((e) => e.text === text)!.location;

describe('buildIndex locations', () => {
  it('labels page, part (top-level heading) and nested step', () => {
    expect(loc('Open the hood')).toBe('Page 1 · Step 1');
    expect(loc('Fluids')).toBe('Page 1 · Part 1');
    expect(loc('Check oil level')).toBe('Page 1 · Part 1 · Step 1');
    expect(loc('Wipe dipstick')).toBe('Page 1 · Part 1 · Step 1.1');
    expect(loc('Fill if low')).toBe('Page 1 · Part 1 · Step 1.2');
    expect(loc('Top up coolant')).toBe('Page 1 · Part 1 · Step 2');
    expect(loc('Check pressure')).toBe('Page 1 · Part 2 · Step 1');
    expect(loc('Wash the car')).toBe('Page 2 · Step 1');
  });

  it('caches by content', () => {
    expect(getIndex(doc)).toBe(getIndex(doc));
  });
});

describe('search', () => {
  const index = buildIndex(doc);
  const texts = (q: string) => search(index, q).map((r) => r.entry.text);

  it('finds exact and prefix matches first', () => {
    expect(texts('oil')[0]).toBe('Check oil level');
    expect(texts('cool')).toContain('Top up coolant');
  });

  it('fuzzy: kil / gil find oil and fill', () => {
    for (const q of ['kil', 'gil']) {
      const found = texts(q);
      expect(found).toContain('Check oil level');
      expect(found).toContain('Fill if low');
    }
  });

  it('matches notes and multi-word queries', () => {
    expect(texts('5w')).toContain('Fill if low');
    expect(texts('check pres')).toEqual(['Check pressure']);
  });

  it('ignores very short fuzzy terms and empty queries', () => {
    expect(texts('')).toEqual([]);
    expect(texts('zq')).toEqual([]);
  });

  it('editDistance handles swaps', () => {
    expect(editDistance('oil', 'oli')).toBe(1);
    expect(editDistance('kil', 'fill')).toBe(2);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });
});

import { formatStep, stepMap } from './numbering';

describe('numbering', () => {
  it('formats steps for each style', () => {
    expect(formatStep('2.1', 'none')).toBe('');
    expect(formatStep('2.1', 'numbers')).toBe('1.');
    expect(formatStep('2.1', 'steps')).toBe('2.1');
    expect(formatStep(undefined, 'steps')).toBe('');
  });
  it('maps item ids to steps', () => {
    const map = stepMap(doc);
    const wipe = buildIndex(doc).find((e) => e.text === 'Wipe dipstick')!;
    expect(map.get(wipe.id)).toBe('1.1');
  });
});
