# Checklist format v2 (paper forms)

Plan: `.knowledge/plans/table-editor.md` (v2 is the format of table checklists; the old paper-editor plan is in `plans/paper-editor-old.md`). The code is in `src/core/model/v2/`, which is pure TypeScript, tested in `v2.test.ts`.

| File | What |
| --- | --- |
| `types.ts` | `DocV2`, the 8 block types, `Column` (8 kinds), `Row`, `PageSetup`, `HeaderFooter` slots, `AssetMeta`, `PALETTE`, `THEMES`, limits (8 columns, depth 6) |
| `factory.ts` | `createDocV2`, `createColumn` (default options: Yes/No/N/A, Not started…Complete, High/Medium/Low), `createRow`, `createSimpleChecklist` |
| `migrate.ts` | `v1ToV2` (lossless, keeps ids), `isSimpleV2` (+ reason), `v2ToV1` (simple docs only) |
| `validate.ts` | `validateDocV2(json)` reads **v1 or v2**. It is lenient, and warnings carry paths. It returns `{doc, assets (bytes), errors, warnings}` |
| `serialize.ts` | `toJsonV2(doc, {includeProgress, assetData})` (ids kept, defaults left out) and `usedAssetIds(doc)` |
| `progress.ts` | the done rule per table: check column ticked → all choice columns answered → status on its last option; `docProgressV2` |
| `ops.ts` | blocks (`findBlock` also inside split, add/remove/move), columns (add/remove/edit; changing the kind drops cells that no longer fit; the main column can't go), rows (locate/add after/under/move/remove), `setCell` with type checks |
| `importAny.ts` | `parseAnyChecklistText` for the **Import dialog**: v1 as before, simple v2 → v1, rich v2 → a clear error and nothing imported |

## Rules worth knowing

- **Main column:** each table has exactly one `main` text column, enforced by the validator. A row's main text is `row.text`; the other cells are in `row.values[columnId]`. In JSON, `values` may be keyed by column id **or** column label (the label case is ignored). An empty string counts as "no answer".
- **Choice values:** choice, status and priority values are matched to their options case-insensitively. Anything else becomes a warning and is dropped. Check values are coerced to booleans.
- **Assets:** the doc keeps only metadata (`doc.assets`). Bytes are in IndexedDB, and only exported JSON embeds them (`assets.{id}.data` = base64; a `data:` prefix is accepted). Share links carry no bytes. Header/footer/image/title references to unknown assets are dropped with a warning.
- **Migration from v1:**
  - Each v1 page becomes an optional text block with `style:"heading"` (the page title), then a `checklist` with columns `main` (Task) and `check` (Done).
  - Pages after the first are preceded by a `pageBreak`.
  - Headings become `section` rows.
  - `numbering: "inherit"` follows Settings → Step numbers.
- **"Simple" v2** means the list editor can show it without loss. All of these hold:
  - no assets, header/footer, theme or accent, and portrait/normal page setup
  - an optional title block first
  - per page: an optional heading text, then exactly one Task + Done table
  - rows are only task/section, no colors, and no values other than the check column

## Not wired yet (later phases)

The app still edits and exports v1. The JSON panel, share links and the AI tools also use v1. Paste or import of v2 only goes through `parseAnyChecklistText`. When the paper renderer and editor arrive:
- the store switches to `DocV2` in memory
- `docStore` then saves v2 JSON
- `reviveDoc` grows a v2 path
- export writes v2

Until then, keep both formats in step with the CLAUDE.md format-contract rule.
