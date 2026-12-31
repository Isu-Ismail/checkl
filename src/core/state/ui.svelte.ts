/**
 * View preferences (not part of the checklist data). Persisted per browser.
 * - mode:   'view' = read-only reading/ticking, 'edit' = tree editor + JSON panel
 * - layout: 'scroll' = pages as cards in one continuous list,
 *           'pages'  = PDF-viewer style paper sheets (A4 proportions)
 * - direction: how the paper sheets are laid out, 'vertical' (top to bottom)
 *              or 'horizontal' (side by side, scroll sideways)
 * - settings: display formats chosen in the Settings dialog (see `Settings`)
 */
import { readJson, writeJson } from './storage';

export type Mode = 'view' | 'edit';
export type Layout = 'scroll' | 'pages';
export type Direction = 'vertical' | 'horizontal';

// Display settings live in the model (they can also be saved inside a checklist).
import { CHOICES, DEFAULT_SETTINGS, RANGES, type ChoiceKey, type NumberKey, type Settings } from '../model/settings';
export { CHOICES, DEFAULT_SETTINGS, RANGES, type Settings };

const KEY = 'checkl:v1:ui';

interface Saved {
  mode?: Mode;
  layout?: Layout;
  direction?: Direction;
  jsonOpen?: boolean;
  settings?: Partial<Settings> & { density?: string; textSize?: string };
}

class UiState {
  mode = $state<Mode>('edit');
  layout = $state<Layout>('scroll');
  direction = $state<Direction>('vertical');
  jsonOpen = $state(true);
  settings = $state<Settings>({ ...DEFAULT_SETTINGS });

  init() {
    const saved = readJson<Saved>(KEY) ?? {};
    if (saved.mode === 'view' || saved.mode === 'edit') this.mode = saved.mode;
    if (saved.layout === 'scroll' || saved.layout === 'pages') this.layout = saved.layout;
    if (saved.direction === 'vertical' || saved.direction === 'horizontal') this.direction = saved.direction;
    if (typeof saved.jsonOpen === 'boolean') this.jsonOpen = saved.jsonOpen;
    const s = saved.settings ?? {};
    const target = this.settings as unknown as Record<string, unknown>;
    for (const key of Object.keys(CHOICES) as ChoiceKey[]) {
      const value = s[key];
      if (value !== undefined && (CHOICES[key] as readonly string[]).includes(value)) target[key] = value;
    }
    for (const key of Object.keys(RANGES) as NumberKey[]) {
      const value = s[key];
      const r = RANGES[key];
      if (typeof value === 'number' && value >= r.min && value <= r.max) target[key] = value;
    }
    // Older saves had presets instead of numbers.
    if (s.fontSize === undefined && s.textSize) this.settings.fontSize = { sm: 14, md: 16, lg: 18 }[s.textSize] ?? 16;
    if (s.rowSpacing === undefined && s.density) this.settings.rowSpacing = s.density === 'compact' ? 2 : 6;
  }

  private persist() {
    writeJson(KEY, {
      mode: this.mode,
      layout: this.layout,
      direction: this.direction,
      jsonOpen: this.jsonOpen,
      settings: { ...this.settings },
    } satisfies Saved);
  }

  setMode(mode: Mode) {
    this.mode = mode;
    this.persist();
  }

  /** One control covers both: list, sheets top-to-bottom, sheets side-by-side. */
  setView(layout: Layout, direction: Direction = this.direction) {
    this.layout = layout;
    this.direction = direction;
    this.persist();
  }

  toggleJson() {
    this.jsonOpen = !this.jsonOpen;
    this.persist();
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]) {
    this.settings[key] = value;
    this.persist();
  }

  resetSettings() {
    this.settings = { ...DEFAULT_SETTINGS };
    this.persist();
  }
}

export const ui = new UiState();
