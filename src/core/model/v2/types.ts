/**
 * Checklist format v2: a "paper form" made of blocks (title, text, info fields,
 * checklist tables with typed columns, images, signatures, split, page breaks),
 * plus page setup, theme, header/footer and image assets.
 *
 * Plan: .knowledge/plans/table-editor.md. v1 docs migrate losslessly (migrate.ts).
 * In-memory shape: every field present, ids on blocks/columns/rows. Asset bytes are
 * NOT in the doc: `assets` holds metadata; bytes live in IndexedDB (core/state/db.ts)
 * and are embedded only in exported JSON.
 */
import type { Settings } from '../settings';

export const FORMAT_V2 = 2;
export const MAX_COLUMNS = 8;
export const MAX_ROW_DEPTH = 6;

export const PALETTE = ['none', 'lemon', 'mint', 'blush', 'lilac', 'azure', 'coral', 'ink'] as const;
export type PaletteColor = (typeof PALETTE)[number];

export const THEMES = ['classic', 'banded', 'minimal', 'grid'] as const;
export type ThemeName = (typeof THEMES)[number];

export interface PageSetup {
  size: 'A4' | 'LETTER';
  orientation: 'portrait' | 'landscape';
  margins: 'narrow' | 'normal' | 'wide';
}

export type SlotPart =
  | { type: 'text'; text: string }
  | { type: 'image'; assetId: string; heightMm: number }
  | { type: 'pageNumber' }
  | { type: 'date' }
  | { type: 'title' }
  | { type: 'field'; label: string };

export interface HeaderFooter {
  left: SlotPart[];
  center: SlotPart[];
  right: SlotPart[];
  firstPageOnly: boolean;
}

export interface AssetMeta {
  id: string;
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  w: number;
  h: number;
  name: string;
}

// ---- tables ----

export const COLUMN_KINDS = ['text', 'check', 'choice', 'status', 'priority', 'date', 'person', 'number'] as const;
export type ColumnKind = (typeof COLUMN_KINDS)[number];

export interface Column {
  id: string;
  kind: ColumnKind;
  label: string;
  /** % of the table width; 0 = share the rest equally */
  width: number;
  /** the main text column (exactly one per table, kind 'text') */
  main: boolean;
  /** choice/status/priority options */
  options: string[];
  /** how a choice column draws */
  style: 'boxes' | 'circles' | 'dropdown';
  hiddenInPdf: boolean;
}

export type CellValue = string | number | boolean | null;

export interface Row {
  id: string;
  kind: 'task' | 'section' | 'note';
  /** main text (task text, section title, note text) */
  text: string;
  /** cells of the non-main columns, by column id */
  values: Record<string, CellValue>;
  note: string;
  color: PaletteColor;
  children: Row[];
}

/** 'inherit' = follow Settings -> Step numbers */
export type Numbering = 'inherit' | 'none' | '1' | '1.1' | '1a';

// ---- blocks ----

export interface TitleBlock {
  id: string;
  type: 'title';
  /** shows doc.title and (optionally) doc.description */
  showDescription: boolean;
  assetId: string;
}
export interface TextBlock {
  id: string;
  type: 'text';
  text: string;
  style: 'plain' | 'heading' | 'banner';
  color: PaletteColor;
}
export interface FieldsBlock {
  id: string;
  type: 'fields';
  fields: { label: string; value: string }[];
  perRow: 1 | 2 | 3 | 4;
}
export interface ChecklistBlock {
  id: string;
  type: 'checklist';
  columns: Column[];
  rows: Row[];
  numbering: Numbering;
}
export interface ImageBlock {
  id: string;
  type: 'image';
  assetId: string;
  width: 25 | 50 | 75 | 100;
  align: 'left' | 'center' | 'right';
}
export interface SignatureBlock {
  id: string;
  type: 'signature';
  labels: string[];
}
export interface SplitBlock {
  id: string;
  type: 'split';
  side: 'left' | 'right';
  sideWidth: 25 | 33 | 40;
  aside: TextBlock | ImageBlock;
  main: ChecklistBlock | TextBlock | FieldsBlock;
}
export interface PageBreakBlock {
  id: string;
  type: 'pageBreak';
}

export type Block = TitleBlock | TextBlock | FieldsBlock | ChecklistBlock | ImageBlock | SignatureBlock | SplitBlock | PageBreakBlock;
export type BlockType = Block['type'];
export const BLOCK_TYPES: BlockType[] = ['title', 'text', 'fields', 'checklist', 'image', 'signature', 'split', 'pageBreak'];

export interface DocV2 {
  version: typeof FORMAT_V2;
  title: string;
  description: string;
  settings: Partial<Settings>;
  theme: ThemeName;
  accent: PaletteColor;
  page: PageSetup;
  header: HeaderFooter;
  footer: HeaderFooter;
  assets: Record<string, AssetMeta>;
  blocks: Block[];
}

/** Asset bytes as carried in JSON (base64) — kept outside DocV2. */
export interface AssetData extends AssetMeta {
  data: string;
}

// ---- defaults / factories ----

export const DEFAULT_PAGE: PageSetup = { size: 'A4', orientation: 'portrait', margins: 'normal' };

export const emptyHeaderFooter = (): HeaderFooter => ({ left: [], center: [], right: [], firstPageOnly: false });

export const DEFAULT_OPTIONS: Partial<Record<ColumnKind, string[]>> = {
  choice: ['Yes', 'No', 'N/A'],
  status: ['Not started', 'In progress', 'Complete'],
  priority: ['High', 'Medium', 'Low'],
};
