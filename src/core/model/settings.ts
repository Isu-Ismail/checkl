/**
 * Display settings: how checklist rows look on screen, in the PDF and in print.
 *
 * Two places hold them:
 * - the browser's own defaults (`ui.settings`, core/state/ui.svelte.ts)
 * - optionally the checklist itself (`doc.settings`, saved in its JSON as "settings")
 * The checklist wins; see `effectiveSettings()` in core/state/settings.svelte.ts.
 */

export interface Settings {
  /** Which side of the text the checkbox sits on (UI, PDF, print). */
  checkSide: 'left' | 'right';
  checkShape: 'square' | 'round';
  /** Step numbers before each task: none, "2." (number in its part) or "1.2" (full step path). */
  numbering: 'none' | 'numbers' | 'steps';
  /** How finished tasks look. 'hide' applies to View mode, PDF and print, never the editor. */
  doneStyle: 'strike' | 'dim' | 'hide';
  /** PDF and print: draw ticks for done tasks ('show') or blank boxes to fill in by hand ('blank'). */
  exportTicks: 'show' | 'blank';
  /** Item text size on screen, in px. The PDF uses the same size scaled to points (see export/exportStyle.ts). */
  fontSize: number;
  /** Line height of item text (unitless), same on screen, PDF and print. */
  lineHeight: number;
  /** Space above and below each row, in px on screen (scaled for PDF/print). */
  rowSpacing: number;
}

export const DEFAULT_SETTINGS: Settings = {
  checkSide: 'left',
  checkShape: 'square',
  numbering: 'none',
  doneStyle: 'strike',
  exportTicks: 'show',
  fontSize: 16,
  lineHeight: 1.45,
  rowSpacing: 6,
};

export type ChoiceKey = 'checkSide' | 'checkShape' | 'numbering' | 'doneStyle' | 'exportTicks';
export type NumberKey = 'fontSize' | 'lineHeight' | 'rowSpacing';

export const CHOICES: { [K in ChoiceKey]: readonly Settings[K][] } = {
  checkSide: ['left', 'right'],
  checkShape: ['square', 'round'],
  numbering: ['none', 'numbers', 'steps'],
  doneStyle: ['strike', 'dim', 'hide'],
  exportTicks: ['show', 'blank'],
};

/** Slider ranges for the number settings. */
export const RANGES: { [K in NumberKey]: { min: number; max: number; step: number } } = {
  fontSize: { min: 12, max: 24, step: 1 },
  lineHeight: { min: 1.1, max: 2.2, step: 0.05 },
  rowSpacing: { min: 0, max: 18, step: 1 },
};

export const SETTING_KEYS = [...Object.keys(CHOICES), ...Object.keys(RANGES)] as (keyof Settings)[];

export interface SettingsIssue {
  key: string;
  message: string;
}

/**
 * Read a settings object leniently (from JSON or storage). Valid keys are kept;
 * unknown keys and bad values are reported as issues and dropped, never thrown.
 */
export function parseSettings(raw: unknown): { settings: Partial<Settings>; issues: SettingsIssue[] } {
  const settings: Partial<Settings> = {};
  const issues: SettingsIssue[] = [];
  if (raw === undefined || raw === null) return { settings, issues };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    issues.push({ key: '', message: 'must be an object like { "checkSide": "right" }, ignored' });
    return { settings, issues };
  }
  const out = settings as Record<string, unknown>;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key in CHOICES) {
      const allowed = CHOICES[key as ChoiceKey] as readonly string[];
      if (typeof value === 'string' && allowed.includes(value)) out[key] = value;
      else issues.push({ key, message: `must be one of ${allowed.map((a) => `"${a}"`).join(', ')}, ignored` });
    } else if (key in RANGES) {
      const r = RANGES[key as NumberKey];
      const n = typeof value === 'string' ? Number(value) : value;
      if (typeof n === 'number' && Number.isFinite(n) && n >= r.min && n <= r.max) out[key] = n;
      else issues.push({ key, message: `must be a number from ${r.min} to ${r.max}, ignored` });
    } else {
      issues.push({ key, message: 'unknown setting, ignored' });
    }
  }
  return { settings, issues };
}
