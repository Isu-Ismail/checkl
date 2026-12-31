/** Shared text for header/footer parts (PDF, print and the editor preview). */
import type { HeaderFooter, SlotPart } from '$core/model/v2/types';

export const SLOTS = ['left', 'center', 'right'] as const;
export type SlotName = (typeof SLOTS)[number];

export const MM_TO_PT = 72 / 25.4;

export function todayText(): string {
  return new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Text of a non-image part. `page` is "3 of 7" when known. */
export function partText(p: SlotPart, title: string, page?: { current: number; total: number }): string {
  switch (p.type) {
    case 'text':
      return p.text;
    case 'title':
      return title;
    case 'date':
      return todayText();
    case 'pageNumber':
      return page ? `Page ${page.current} of ${page.total}` : 'Page 1 of 1';
    case 'field':
      return `${p.label}: ____________`;
    case 'image':
      return '';
  }
}

export function isEmptyHf(h: HeaderFooter): boolean {
  return !h.left.length && !h.center.length && !h.right.length;
}

/** Rough height of a header/footer in points (tallest slot). */
export function hfHeightPt(h: HeaderFooter, lineHeightPt: number): number {
  return Math.max(0, ...SLOTS.map((s) => h[s].reduce((sum, p) => sum + (p.type === 'image' ? p.heightMm * MM_TO_PT : lineHeightPt), 0)));
}
