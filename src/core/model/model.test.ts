import { describe, expect, it } from 'vitest';
import { extractJson, removeTrailingCommas } from './extract';
import { parseChecklistText, reviveDoc, validateDoc } from './validate';
import { stringifyDoc, toExportJson } from './serialize';
import * as tree from './tree';
import { createDoc, createItem, createPage, MAX_DEPTH, type ChecklistDoc } from './types';

const sample = {
  version: 1,
  title: 'Trip',
  pages: [
    { title: 'Before', items: [{ text: 'Passport', children: [{ text: 'Check expiry' }] }, { text: 'Bags' }] },
    { items: [{ text: 'Lock door', checked: true }] },
  ],
};

function doc(): ChecklistDoc {
  return validateDoc(structuredClone(sample)).doc!;
}

function texts(d: ChecklistDoc) {
  return d.pages.map((p) => p.items.map((i) => i.text));
}

describe('extractJson', () => {
  it('reads fenced json with prose around it', () => {
    const text = 'Sure!\n```json\n{"title":"A","pages":[]}\n```\nEnjoy';
    expect(JSON.parse(extractJson(text))).toEqual({ title: 'A', pages: [] });
  });
  it('reads raw object wrapped in prose', () => {
    expect(JSON.parse(extractJson('Here: {"a":1} bye'))).toEqual({ a: 1 });
  });
  it('removes trailing commas but not commas in strings', () => {
    expect(removeTrailingCommas('{"a":[1,2,],"b":"x,}",}')).toBe('{"a":[1,2],"b":"x,}"}');
  });
});

describe('validateDoc', () => {
  it('accepts a good doc and fills defaults', () => {
    const r = validateDoc(sample);
    expect(r.errors).toEqual([]);
    expect(r.doc!.pages[0].items[0]).toMatchObject({ text: 'Passport', type: 'task', checked: false, note: '' });
    expect(r.doc!.pages[1].items[0].checked).toBe(true);
  });

  it('reports paths for missing text', () => {
    const r = validateDoc({ version: 1, title: 'x', pages: [{ items: [{ txt: 'a' }] }] });
    expect(r.doc).toBeNull();
    expect(r.errors[0].path).toBe('pages[0].items[0].text');
    expect(r.warnings.some((w) => w.message.includes('unknown field "txt"'))).toBe(true);
  });

  it('wraps top-level items into one page', () => {
    const r = validateDoc({ title: 'x', items: ['a', { text: 'b' }] });
    expect(r.errors).toEqual([]);
    expect(texts(r.doc!)).toEqual([['a', 'b']]);
  });

  it('rejects unsupported versions and non-objects', () => {
    expect(validateDoc({ version: 2, title: 'x', pages: [] }).doc).toBeNull();
    expect(validateDoc([1, 2]).doc).toBeNull();
  });

  it('rejects nesting deeper than MAX_DEPTH', () => {
    let item: Record<string, unknown> = { text: 'leaf' };
    for (let i = 0; i < MAX_DEPTH; i++) item = { text: `l${i}`, children: [item] };
    const r = validateDoc({ version: 1, title: 'x', pages: [{ items: [item] }] });
    expect(r.doc).toBeNull();
  });

  it('drops empty items with a warning', () => {
    const r = validateDoc({ version: 1, title: 'x', pages: [{ items: [{ text: '' }, { text: 'ok' }] }] });
    expect(texts(r.doc!)).toEqual([['ok']]);
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it('parseChecklistText reports invalid JSON', () => {
    const r = parseChecklistText('{ nope');
    expect(r.doc).toBeNull();
    expect(r.errors[0].message).toMatch(/not valid JSON/);
  });
});

describe('serialize', () => {
  it('strips ids and defaults and round-trips', () => {
    const json = toExportJson(doc());
    expect(json).toEqual(sample);
    expect(validateDoc(JSON.parse(stringifyDoc(doc()))).doc).not.toBeNull();
  });
  it('drops checked when includeProgress is false', () => {
    expect(JSON.stringify(toExportJson(doc(), { includeProgress: false }))).not.toContain('checked');
  });
  it('reviveDoc keeps ids and empty rows', () => {
    const d = createDoc();
    const back = reviveDoc(JSON.parse(JSON.stringify(d)))!;
    expect(back.pages[0].items[0].id).toBe(d.pages[0].items[0].id);
    expect(back.pages[0].items[0].text).toBe('');
  });
});

describe('tree ops', () => {
  it('indent / outdent', () => {
    const d = doc();
    const bags = d.pages[0].items[1];
    expect(tree.indent(d, bags.id)).toBe(true);
    expect(d.pages[0].items[0].children.map((c) => c.text)).toEqual(['Check expiry', 'Bags']);
    expect(tree.outdent(d, bags.id)).toBe(true);
    expect(texts(d)[0]).toEqual(['Passport', 'Bags']);
    expect(tree.indent(d, d.pages[0].items[0].id)).toBe(false); // first item cannot indent
    expect(tree.outdent(d, d.pages[0].items[0].id)).toBe(false); // top level cannot outdent
  });

  it('moves across pages at the edges', () => {
    const d = doc();
    const lock = d.pages[1].items[0];
    expect(tree.moveUp(d, lock.id)).toBe(true);
    expect(texts(d)).toEqual([['Passport', 'Bags', 'Lock door'], []]);
    expect(tree.moveDown(d, lock.id)).toBe(true);
    expect(texts(d)).toEqual([['Passport', 'Bags'], ['Lock door']]);
  });

  it('splits and merges pages', () => {
    const d = doc();
    const bags = d.pages[0].items[1];
    expect(tree.canSplitAt(d, d.pages[0].items[0].id)).toBe(false);
    const page = tree.splitPageAt(d, bags.id)!;
    expect(texts(d)).toEqual([['Passport'], ['Bags'], ['Lock door']]);
    expect(tree.mergeWithPrevious(d, page.id)).toBe(true);
    expect(texts(d)).toEqual([['Passport', 'Bags'], ['Lock door']]);
  });

  it('removeItem returns previous item as focus', () => {
    const d = doc();
    const bags = d.pages[0].items[1];
    const r = tree.removeItem(d, bags.id)!;
    expect(r.focusId).toBe(d.pages[0].items[0].children[0].id);
  });

  it('removePage keeps at least one page', () => {
    const d = createDoc({ pages: [createPage({ items: [createItem({ text: 'a' })] })] });
    tree.removePage(d, d.pages[0].id);
    expect(d.pages).toHaveLength(1);
  });

  it('progress counts tasks only', () => {
    const d = doc();
    tree.toggleHeading(d, d.pages[0].items[1].id);
    expect(tree.docProgress(d)).toEqual({ done: 1, total: 3 });
  });
});

import { parseSettings } from './settings';

describe('checklist settings', () => {
  const withSettings = {
    version: 1,
    title: 'S',
    settings: { checkSide: 'right', numbering: 'steps', fontSize: 18, lineHeight: '1.6' },
    pages: [{ items: [{ text: 'a' }] }],
  };

  it('validates, keeps good values and round-trips through export', () => {
    const r = validateDoc(withSettings);
    expect(r.errors).toEqual([]);
    expect(r.doc!.settings).toEqual({ checkSide: 'right', numbering: 'steps', fontSize: 18, lineHeight: 1.6 });
    const json = toExportJson(r.doc!);
    expect(json.settings).toEqual(r.doc!.settings);
    expect(Object.keys(json)).toEqual(['version', 'title', 'settings', 'pages']);
    expect(validateDoc(JSON.parse(stringifyDoc(r.doc!))).doc!.settings).toEqual(r.doc!.settings);
  });

  it('bad or unknown settings are warnings, not errors', () => {
    const r = validateDoc({ ...withSettings, settings: { checkSide: 'middle', fontSize: 99, sparkle: true } });
    expect(r.errors).toEqual([]);
    expect(r.doc!.settings).toEqual({});
    expect(r.warnings.map((w) => w.path)).toEqual(expect.arrayContaining(['settings.checkSide', 'settings.fontSize', 'settings.sparkle']));
    expect(parseSettings('nope').issues).toHaveLength(1);
  });

  it('omits empty settings from export and keeps them in reviveDoc', () => {
    expect('settings' in toExportJson(doc())).toBe(false);
    const d = validateDoc(withSettings).doc!;
    expect(reviveDoc(JSON.parse(JSON.stringify(d)))!.settings).toEqual(d.settings);
  });
});
