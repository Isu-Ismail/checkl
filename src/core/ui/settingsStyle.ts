/**
 * Turn display settings into the attributes/CSS variables the theme.css
 * "Display settings" rules read. Spread on any container: <main {...settingsAttrs(s)}>.
 */
import type { Settings } from '../state/ui.svelte';

export function settingsAttrs(s: Settings): Record<string, string> {
  return {
    'data-check-side': s.checkSide,
    'data-check-shape': s.checkShape,
    style: `--item-font:${s.fontSize}px;--item-leading:${s.lineHeight};--item-pad:${s.rowSpacing}px`,
  };
}
