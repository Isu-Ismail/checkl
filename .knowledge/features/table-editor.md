# Table checklists (`features/table-editor`)

A second kind of doc next to the list checklist. Plan: `.knowledge/plans/table-editor.md`. Data format: `features/format-v2.md`.

## Where the doc lives

- `app.kind` is `'list' | 'table'`. List content is in `app.doc` (v1), table content in `app.table` (`DocV2`). Only one is the open doc at a time.
- `app.snapshot()` is the JSON of whichever is open. It drives autosave, undo history and the pagehide backup.
- `app.actTable(fn)` = `app.act` for tables (one undo step). `app.replaceTable(doc)` = JSON panel edits. `app.focusCell(rowId, colId)` focuses `[data-cell="<row>:<col>"]`.
- Stored docs: a string with `version: 2` and `blocks` is a table (`reviveTable`, shape check only, ids kept). Everything else goes through `reviveDoc` (v1). Library entries for tables have `kind: 'table'`; old entries have no `kind` and are lists.
- Ways in:
  - "Table" in the library menu (`app.newTable()`)
  - "Copy as table" under the list editor (`app.copyAsTable()`, via `v1ToV2`; the list stays)
  - Import of a rich v2 file (`parseImport` in `core/model/v2/importAny.ts`; image bytes go to the asset store)
- Settings (`effectiveSettings`, `setDocSetting`, `clearDocSettings`) read and write the open doc's `settings`, list or table.

## Components

- `TableEditor.svelte`:
  - The header card: title, description, overall progress, JSON download (`toJsonV2` with asset bytes).
  - The blocks: text (heading / text / banner with a palette color), checklist tables and page breaks.
  - Other v2 blocks show as a "kept, not shown yet" placeholder.
  - The add bar: Add table, Heading, Text, Page break.
- `TableBlock.svelte`: one table, a real `<table class="grid-table">` in an `overflow-x-auto` box.
  - Edit mode:
    - The column header holds the name input and a column menu.
    - A last "+" header cell adds a column.
    - Each row ends in a menu cell.
  - View mode: the structure is fixed, but cells can still be filled in.
  - The toolbar holds the row-numbering select (`inherit` follows Settings → Step numbers) and move/delete for the table.
  - Done rows follow Settings → finished style: strike or dim, and in View, hide (leaf rows only).
- `Cell.svelte`, one per column kind:
  - check: the `.check` box
  - choice: `.choice-group` buttons (boxes or circles), or a dropdown
  - status and priority: select
  - date: native date input
  - number, text and person: inputs
  - Clicks are one undo step each; typing is grouped by the history pause.
- `ColumnMenu.svelte` (name, type, options one per line, choice look, width %, move, delete; the main column can't change type or be deleted) and `RowMenu.svelte` (add below / sub-row, move, indent/outdent, row type task/section/note, add note, color, delete).
- `TableJsonPanel.svelte`:
  - Two-way v2 JSON, the same behavior as the list panel.
  - Asset metadata is shown without the bytes, so editing the JSON keeps image references.
  - It refuses a change of `version`.
- `tableView.ts` (pure, tested): `flattenRows` (display lines, depth, step labels `1` / `1.1` / `1a`, which restart after a top-level section), `resolveNumbering`, labels, palette classes, column widths.
- `core/ui/FloatMenu.svelte`: a dropdown in the top layer (HTML `popover`), so a scrolling table does not clip it. It closes on outside click, Esc, scroll and resize.

## Keyboard

The key map is `tableKeys.ts` (`tableKeyAction`, pure and tested). It is the source of truth, and the Help dialog lists the same keys. One `onKey` handler on `<tbody>` in `TableBlock.svelte` runs the action. Every focusable cell control carries `data-cell="<rowId>:<colId>"`, including each choice button.

- Edit mode only:
  - Enter: row below. Shift+Enter: sub-row. Ctrl+Shift+Enter: row above.
  - Tab / Shift+Tab: indent / outdent in the row text. In other cells, Tab is left to the browser and moves to the next cell.
  - Ctrl+] / Ctrl+[: indent / outdent. Alt+←/→ does the same.
  - Alt+↑/↓: move the row.
  - Ctrl+D: duplicate the row with its sub-rows, under new ids.
  - Ctrl+Shift+1/2/3: make it a task / section / note row (matched by `e.code`).
  - Ctrl+Shift+Backspace: delete the row. Backspace on an empty row deletes it too.
- Both modes:
  - Ctrl+Enter: done / not done. It toggles the checkbox; with no checkbox, it flips the status between its first and last option; with neither, it cycles the first choice column.
  - ↑/↓: the same column in the row above or below. Selects and number inputs keep their arrows.
  - Enter in an answer cell: the row below.
  - ←/→ at the edge of the text: the previous or next cell.
  - PgUp/PgDn or Ctrl+Home/End: the first / last row.
  - Esc: leave the cell.
- With no cell focused, `TableEditor` enters the table: ↓, Enter, PgUp or Home go to the first cell, and ↑, PgDn or End to the last.
- **Ctrl+Tab cannot be used.** Browsers keep it for switching tabs, so Tab in the row text is the sub-row key.
- Ctrl+Z works outside inputs, as in the list editor.

## PDF and print (phase 2)

- `features/export/tableExport.ts` turns a table into plain paper data (`paperTable`):
  - visible columns (`hiddenInPdf` columns are dropped)
  - lines with step labels and depth
  - cells: main text with note, check box, choice boxes with labels, or text
  - Settings → Boxes "Blank form" empties every answer.
  - Finished rows are struck through or faded, or hidden (leaf rows only).
  - Dates print as a short local date.
- `tablePdf.ts` (`buildTableDocDefinition`, `downloadTablePdf`) draws it with pdfmake:
  - Helvetica, thin lines, a gray header row and section bands.
  - `headerRows: 1` repeats the header on each page, and `dontBreakRows` keeps each row on one page.
  - Page breaks start a new page.
  - Paper size and orientation come from `doc.page`. The PDF dialog shows Portrait/Landscape for tables and saves both into the doc.
  - Text, fields and signature blocks print too. Images don't yet (phase 3).
- `TablePaper.svelte` is the print version of the same data, used by `PrintView` when a table is open:
  - `.paper-table` in `theme.css`; `<thead>` repeats on printed pages.
  - Landscape docs use the named `@page landscape` (`.print-landscape`).
- `core/model/v2/lines.ts` (`flattenRows`, `resolveNumbering`) is shared by the editor, the PDF and print, so numbering matches.

## Page setup, header/footer, images (phase 3)

- `PageSetupDialog.svelte` sets `doc.page` (size, orientation, margins), and `SlotEditor.svelte` edits `doc.header` / `doc.footer`.
  - Each slot holds up to 4 parts: text, logo (6–25 mm high), page number, date, title, or a fill-in field "Label: ____".
  - Header and footer each have a first-page-only toggle.
- The editor shows non-empty headers and footers as dashed strips (`SlotRow`, from export) above and below the blocks.
- Logo next to the title: `TitleBlock.assetId`, set with the "Logo" button in the header card. If the doc has no title block, adding a logo creates one.
- Image blocks: "Image" in the add bar. Their menu sets width 25/50/75/100 %, alignment, replace, move and delete.
- Uploads go through `images.ts` → `pickImage()` (`core/assets`: shrink, then IndexedDB), and the metadata goes into `doc.assets`. `core/ui/AssetImage.svelte` shows an asset by id (object URL).
- PDF (`tablePdf.ts`):
  - Images come in as data URLs: `loadPdfImages`, and `assetPdfDataUrl` converts WebP to PNG, because pdfmake can't draw WebP.
  - The header and footer are pdfmake `header`/`footer` functions, with real "Page n of N". The top and bottom margins grow to fit them (`hfHeightPt`).
  - Without a footer, the PDF keeps the plain "n / total".
- Print (`TablePaper.svelte`):
  - An outer `<thead>`/`<tfoot>` repeats the header and footer on every page.
  - First page only puts them once, at the top or the bottom.
  - Page numbers are left out of print (browsers can't fill them in), so they are PDF only.
- Shared slot text and sizes are in `export/slots.ts`.

## Not for tables yet (hidden in the shell when `app.kind === 'table'`)

- AI prompt, AI chat and share link.
- The List/Pages layout toggle. Tables always use a single column.
