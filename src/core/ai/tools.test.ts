import { describe, expect, it } from 'vitest';
import { runTool, outline, TOOL_DECLARATIONS } from './tools';
import { validateDoc } from '../model/validate';

const fresh = () =>
  validateDoc({
    version: 1,
    title: 'Trip',
    pages: [
      { title: 'Before', items: [{ text: 'Docs', type: 'heading' }, { text: 'Passport', children: [{ text: 'Check expiry' }] }, { text: 'Bags' }] },
      { items: [{ text: 'Lock door' }] },
    ],
  }).doc!;

const idOf = (doc: ReturnType<typeof fresh>, text: string) => {
  const found = JSON.stringify(outline(doc)).match(new RegExp(`"id":"([^"]+)","text":"${text}"`));
  return found![1];
};

describe('AI tools', () => {
  it('declares every tool the executor knows', () => {
    const doc = fresh();
    for (const t of TOOL_DECLARATIONS) expect(runTool(doc, t.name, {}).summary).not.toMatch(/unknown tool/);
    expect(runTool(doc, 'nope').result.ok).toBe(false);
  });

  it('get_checklist returns ids and location labels', () => {
    const r = runTool(fresh(), 'get_checklist');
    expect(r.changed).toBe(false);
    const json = JSON.stringify(r.result);
    expect(json).toContain('"location":"Page 1 · Part 1 · Step 1.1"');
    expect(json).toContain('"page_count":2');
  });

  it('find_items is fuzzy', () => {
    const r = runTool(fresh(), 'find_items', { query: 'pasport' });
    expect((r.result.matches as { text: string }[])[0].text).toBe('Passport');
  });

  it('add_items: end of page, after an item, under a parent, new page', () => {
    const doc = fresh();
    expect(runTool(doc, 'add_items', { page: 2, items: [{ text: 'Turn off gas' }] }).changed).toBe(true);
    expect(doc.pages[1].items.map((i) => i.text)).toEqual(['Lock door', 'Turn off gas']);

    runTool(doc, 'add_items', { after_id: idOf(doc, 'Passport'), items: [{ text: 'Visa', note: 'If needed' }] });
    expect(doc.pages[0].items.map((i) => i.text)).toEqual(['Docs', 'Passport', 'Visa', 'Bags']);

    runTool(doc, 'add_items', { parent_id: idOf(doc, 'Passport'), items: [{ text: 'Photo copy', children: [{ text: 'Color' }] }] });
    expect(doc.pages[0].items[1].children.map((c) => c.text)).toEqual(['Check expiry', 'Photo copy']);
    expect(doc.pages[0].items[1].children[1].children[0].text).toBe('Color');

    runTool(doc, 'add_items', { page: 3, items: [{ text: 'Relax' }] });
    expect(doc.pages).toHaveLength(3);
    expect(runTool(doc, 'add_items', { page: 9, items: [{ text: 'x' }] }).result.ok).toBe(false);
    expect(runTool(doc, 'add_items', { items: [] }).result.ok).toBe(false);
  });

  it('edit, move, remove items', () => {
    const doc = fresh();
    const bags = idOf(doc, 'Bags');
    expect(runTool(doc, 'edit_item', { id: bags, checked: true, note: 'Two' }).summary).toMatch(/ticked/);
    expect(doc.pages[0].items[2]).toMatchObject({ checked: true, note: 'Two' });
    expect(runTool(doc, 'move_item', { id: bags, direction: 'indent' }).changed).toBe(true);
    expect(doc.pages[0].items[1].children.map((c) => c.text)).toEqual(['Check expiry', 'Bags']);
    expect(runTool(doc, 'move_item', { id: bags, direction: 'sideways' }).result.ok).toBe(false);
    expect(runTool(doc, 'remove_item', { id: bags }).changed).toBe(true);
    expect(runTool(doc, 'remove_item', { id: 'missing' }).result.ok).toBe(false);
  });

  it('pages, info and settings', () => {
    const doc = fresh();
    runTool(doc, 'add_page', { title: 'After', after_page: 1 });
    expect(doc.pages.map((p) => p.title)).toEqual(['Before', 'After', '']);
    runTool(doc, 'edit_page', { page: 2, title: 'Arrival' });
    expect(doc.pages[1].title).toBe('Arrival');
    runTool(doc, 'edit_page', { page: 2, remove: true });
    expect(doc.pages).toHaveLength(2);
    runTool(doc, 'split_page', { id: idOf(doc, 'Bags') });
    expect(doc.pages).toHaveLength(3);
    runTool(doc, 'set_info', { title: 'Holiday' });
    expect(doc.title).toBe('Holiday');
    const s = runTool(doc, 'set_settings', { checkSide: 'right', fontSize: 99 });
    expect(doc.settings).toEqual({ checkSide: 'right' });
    expect((s.result.ignored as string[]).join()).toMatch(/fontSize/);
  });

  it('replace_checklist validates the JSON', () => {
    const doc = fresh();
    expect(runTool(doc, 'replace_checklist', { checklist_json: '{bad' }).result.ok).toBe(false);
    expect(runTool(doc, 'replace_checklist', { checklist_json: '{"title":"x","pages":[{"items":[{"txt":"a"}]}]}' }).result.ok).toBe(false);
    const r = runTool(doc, 'replace_checklist', {
      checklist_json: JSON.stringify({ version: 1, title: 'New', settings: { numbering: 'steps' }, pages: [{ items: [{ text: 'a' }] }, { items: [{ text: 'b' }] }] }),
    });
    expect(r.changed).toBe(true);
    expect(doc.title).toBe('New');
    expect(doc.pages).toHaveLength(2);
    expect(doc.settings).toEqual({ numbering: 'steps' });
  });
});
