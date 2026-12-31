/**
 * Step numbers shown before tasks (Settings → Numbering), shared by the UI and the PDF.
 * Built from the search index, so numbering matches the "Page · Part · Step" labels:
 * steps restart at each top-level heading, nested steps are dotted ("2.1").
 */
import { buildIndex, getIndex } from './search';
import type { ChecklistDoc } from './types';

export type Numbering = 'none' | 'numbers' | 'steps';

/** id -> step path ("2.1"); headings and empty rows are not in the map. */
export function stepMap(doc: ChecklistDoc, cached = true): Map<string, string> {
  const index = cached ? getIndex(doc) : buildIndex(doc);
  const map = new Map<string, string>();
  for (const e of index) if (e.step) map.set(e.id, e.step);
  return map;
}

/** "2.1" -> "1." (numbers) or "2.1" (steps); '' when numbering is off. */
export function formatStep(step: string | undefined, numbering: Numbering): string {
  if (!step || numbering === 'none') return '';
  if (numbering === 'numbers') return `${step.split('.').pop()}.`;
  return step;
}
