/**
 * Import text that may be v1 or v2 checklist JSON.
 *
 * - v1, and v2 files that only use what the list editor can show (`isSimpleV2`),
 *   open as a list checklist.
 * - richer v2 files (extra columns, sections with colors, ...) open as a table
 *   checklist (features/table-editor), with any image bytes returned in `assets`.
 *
 * `parseAnyChecklistText` is the old list-only entry point (kept for callers that
 * can only take a list): it refuses rich v2 files instead of dropping data.
 */
import { extractJson } from '../extract';
import { parseChecklistText, type Issue, type ValidateResult } from '../validate';
import type { ChecklistDoc } from '../types';
import { isSimpleV2, v2ToV1 } from './migrate';
import { validateDocV2 } from './validate';
import type { AssetData, DocV2 } from './types';

export type ImportResult =
  | { kind: 'list'; doc: ChecklistDoc; assets: []; errors: Issue[]; warnings: Issue[] }
  | { kind: 'table'; doc: DocV2; assets: AssetData[]; errors: Issue[]; warnings: Issue[] }
  | { kind: null; doc: null; assets: []; errors: Issue[]; warnings: Issue[] };

function listResult(r: ValidateResult): ImportResult {
  return r.doc
    ? { kind: 'list', doc: r.doc, assets: [], errors: r.errors, warnings: r.warnings }
    : { kind: null, doc: null, assets: [], errors: r.errors, warnings: r.warnings };
}

export function parseImport(text: string): ImportResult {
  let value: unknown;
  try {
    value = JSON.parse(extractJson(text));
  } catch {
    return listResult(parseChecklistText(text)); // same "not valid JSON" errors as before
  }
  const isV2 = typeof value === 'object' && value !== null && Number((value as { version?: unknown }).version) === 2;
  if (!isV2) return listResult(parseChecklistText(text));

  const r = validateDocV2(value);
  if (!r.doc) return { kind: null, doc: null, assets: [], errors: r.errors, warnings: r.warnings };
  if (isSimpleV2(r.doc).simple) return { kind: 'list', doc: v2ToV1(r.doc)!, assets: [], errors: [], warnings: r.warnings };
  return { kind: 'table', doc: r.doc, assets: r.assets, errors: [], warnings: r.warnings };
}

export function parseAnyChecklistText(text: string): ValidateResult {
  const r = parseImport(text);
  if (r.kind === 'table') {
    const reason = isSimpleV2(r.doc);
    return {
      doc: null,
      errors: [{ path: '', message: `This is a version 2 checklist with ${reason.simple ? 'extra features' : reason.reason}. Import it as a table checklist instead. Nothing was changed.` }],
      warnings: r.warnings,
    };
  }
  return { doc: r.doc, errors: r.errors, warnings: r.warnings };
}
