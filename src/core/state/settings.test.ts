import { describe, expect, it } from 'vitest';
import { app } from './store.svelte';
import { ui } from './ui.svelte';
import { effectiveSettings, isDocSetting, setDocSetting } from './settings.svelte';
import { createDoc } from '../model/types';

describe('effective settings', () => {
  it('checklist settings override browser defaults; others fall through', () => {
    ui.settings.checkSide = 'left';
    ui.settings.fontSize = 16;
    app.doc = createDoc({ settings: { checkSide: 'right' } });
    expect(effectiveSettings().checkSide).toBe('right');
    expect(effectiveSettings().fontSize).toBe(16);
    expect(isDocSetting('checkSide')).toBe(true);
    expect(isDocSetting('fontSize')).toBe(false);

    setDocSetting('fontSize', 20);
    expect(app.doc.settings.fontSize).toBe(20);
    expect(effectiveSettings().fontSize).toBe(20);
    expect(ui.settings.fontSize).toBe(16); // browser default untouched
  });
});
