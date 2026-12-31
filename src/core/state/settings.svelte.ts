/**
 * The settings actually in effect for the open checklist:
 * browser defaults (`ui.settings`) overridden by the checklist's own `settings`.
 *
 * Readers call `effectiveSettings()` (reactive: it reads $state). Writers use
 * `setDocSetting()` so changes are saved with the checklist (and undoable).
 */
import { app } from './store.svelte';
import { ui } from './ui.svelte';
import type { Settings } from '../model/settings';

/** The open checklist's own settings (list or table). */
function own(): Partial<Settings> {
  return (app.kind === 'table' ? app.table.settings : app.doc.settings) ?? {};
}

export function effectiveSettings(): Settings {
  return { ...ui.settings, ...own() };
}

/** True when the open checklist sets this key itself (instead of using the browser default). */
export function isDocSetting(key: keyof Settings): boolean {
  return Object.prototype.hasOwnProperty.call(own(), key);
}

/** Save a setting into the open checklist. Undo history groups quick changes (slider drags). */
export function setDocSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  const target = app.kind === 'table' ? app.table : app.doc;
  target.settings ??= {};
  target.settings[key] = value;
}

/** Copy the checklist's effective settings into the browser defaults (for new checklists). */
export function useDocSettingsAsDefault(): void {
  const current = effectiveSettings();
  for (const key of Object.keys(current) as (keyof Settings)[]) ui.set(key, current[key] as never);
  app.toast('Saved as your default settings for new checklists.');
}

/** Drop the checklist's own settings so it follows the browser defaults again (one undo step). */
export function clearDocSettings(): void {
  if (app.kind === 'table') {
    app.actTable((d) => {
      d.settings = {};
    });
    return;
  }
  app.act((d) => {
    d.settings = {};
  });
}
