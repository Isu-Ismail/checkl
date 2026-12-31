/**
 * Sizes shared by the PDF (pdf.ts) and the print view (PaperDoc.svelte), derived from
 * the same numbers the screen uses (Settings -> Font size, Line height, Row spacing),
 * so all three outputs match. PDF/print values are in points.
 *
 * Screen px -> print pt: 16px text is set at 10.5pt, a normal size for printed lists.
 */
import type { Settings } from '$core/state/ui.svelte';

const PX_TO_PT = 10.5 / 16;

export interface ExportMetrics {
  fontPt: number;
  lineHeight: number;
  /** space above and below each row */
  rowGapPt: number;
  /** checkbox size */
  boxPt: number;
}

export function exportMetrics(s: Pick<Settings, 'fontSize' | 'lineHeight' | 'rowSpacing'>): ExportMetrics {
  const fontPt = Math.round(s.fontSize * PX_TO_PT * 10) / 10;
  return {
    fontPt,
    lineHeight: s.lineHeight,
    rowGapPt: Math.round(s.rowSpacing * PX_TO_PT * 0.8 * 10) / 10,
    boxPt: Math.round(fontPt * 0.86 * 10) / 10,
  };
}
