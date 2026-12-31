/** Constructors for v2 objects with every field filled in. */
import { newId } from '../types';
import {
  DEFAULT_OPTIONS,
  DEFAULT_PAGE,
  FORMAT_V2,
  emptyHeaderFooter,
  type Block,
  type ChecklistBlock,
  type Column,
  type ColumnKind,
  type DocV2,
  type Row,
} from './types';

export function createColumn(partial: Partial<Column> & { kind?: ColumnKind } = {}): Column {
  const kind = partial.kind ?? 'text';
  return {
    id: partial.id ?? newId(),
    kind,
    label: partial.label ?? '',
    width: partial.width ?? 0,
    main: partial.main ?? false,
    options: partial.options ?? [...(DEFAULT_OPTIONS[kind] ?? [])],
    style: partial.style ?? (kind === 'choice' ? 'boxes' : 'dropdown'),
    hiddenInPdf: partial.hiddenInPdf ?? false,
  };
}

export function createRow(partial: Partial<Row> = {}): Row {
  return {
    id: partial.id ?? newId(),
    kind: partial.kind ?? 'task',
    text: partial.text ?? '',
    values: partial.values ?? {},
    note: partial.note ?? '',
    color: partial.color ?? 'none',
    children: partial.children ?? [],
  };
}

/** The classic one-checkbox table (what every v1 page becomes). */
export function createSimpleChecklist(rows: Row[] = [createRow()]): ChecklistBlock {
  return {
    id: newId(),
    type: 'checklist',
    columns: [createColumn({ kind: 'text', label: 'Task', main: true }), createColumn({ kind: 'check', label: 'Done', width: 10 })],
    rows,
    numbering: 'inherit',
  };
}

export function createDocV2(partial: Partial<DocV2> = {}): DocV2 {
  return {
    version: FORMAT_V2,
    title: partial.title ?? 'Untitled checklist',
    description: partial.description ?? '',
    settings: partial.settings ?? {},
    theme: partial.theme ?? 'classic',
    accent: partial.accent ?? 'none',
    page: partial.page ?? { ...DEFAULT_PAGE },
    header: partial.header ?? emptyHeaderFooter(),
    footer: partial.footer ?? emptyHeaderFooter(),
    assets: partial.assets ?? {},
    blocks: partial.blocks ?? ([{ id: newId(), type: 'title', showDescription: true, assetId: '' }, createSimpleChecklist()] as Block[]),
  };
}
