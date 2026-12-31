# Plan: paper editor, table checklists, headers/footers, images, templates

_Status: **phase 1 done** (2026-12-28): the model v2 library, IndexedDB storage + migration, and the asset store. Phase 2 (paper renderer + pagination) is next. Decisions by the user:_
- **One model.** Every checklist is a "paper form". Today's lists are a table with one checkbox column, so they look the same as now.
- **Images** are stored in IndexedDB and embedded in the JSON export. Share links leave images out and say so.
- **Pages auto-flow.** Rows flow onto the next sheet, and the table header row plus the page header and footer repeat on every sheet. Manual page breaks stay.
- **First templates:** Inspection (Yes/No/N/A), Project tracker, Assessment (rating scale), Banded onboarding.

## Goal

The reference images (construction, building, project closeout, HR onboarding, fidelity and skill checklists) are paper forms:
- a header with a logo
- info fields ("Job no / Site / Date")
- an instructions banner
- **tables** with numbered rows, section bands, and several answer columns (Yes/No/N/A, a rating scale, Status, Priority, dates, "Actions")
- a footer and a signature line

The editor should **be the paper**: you edit on the A4 sheet itself, WYSIWYG, the same in View, PDF and print. It needs **Excel-like flexibility** (columns, column types, widths) with **list-like ease** (Enter, Tab, keyboard shortcuts, templates).

**Bounded flexibility, by design.** This is a structured form builder, not Word or Canva:
- No free positioning; a page is a vertical stack of blocks.
- A fixed set of block types and column types.
- Colors only from a fixed palette, 2 to 3 font choices, and theme presets.
- At most about 8 columns per table.

This keeps the editor simple, keeps the PDF exact, and lets AI and JSON describe the whole form.

---

## 1. Data model v2 (JSON format `version: 2`)

```jsonc
{
  "version": 2,
  "title": "Construction site checklist",
  "settings": { … },                    // existing display settings (kept)
  "theme": "classic",                   // classic | banded | minimal | grid  (preset look)
  "page": { "size": "A4", "orientation": "portrait", "margins": "normal" },
  "header": { "left": [...], "center": [...], "right": [...], "firstPageOnly": false },
  "footer": { "left": [...], "center": [{ "type": "pageNumber" }], "right": [...] },
  "assets": { "logo1": { "mime": "image/webp", "data": "<base64>", "w": 400, "h": 120 } },
  "blocks": [ Block, … ]               // the document body, flowed onto pages
}
```

**Header and footer slots** hold small parts: `text`, `image (assetId, height)`, `pageNumber` ("Page n of N"), `date`, `field (label)`, and `title`.

**Block types** (vertical stack):

| Block | Used for |
| --- | --- |
| `title` | big title + optional subtitle and logo (from `assets`) |
| `text` | a paragraph (instructions, purpose), optionally as a **banner** (inverted or colored band) |
| `fields` | an info-field grid: label + blank line or value, 1–4 per row ("Job No: ___ Site: ___ Date: ___") |
| `checklist` | **the table**: columns + rows (below) |
| `image` | a picture with a width setting (25/50/75/100%) and alignment |
| `signature` | signature lines: "Name / Signature / Date" × n |
| `split` | two columns: a narrow side column (text or image) beside a block, like HR onboarding. One level deep only |
| `pageBreak` | a forced new sheet |

**Checklist table:**
```jsonc
{
  "type": "checklist",
  "numbering": "1. / a.",               // none | 1 | 1.1 | 1. / a.
  "columns": [
    { "id": "task", "kind": "text", "label": "Task or condition", "width": 50, "main": true },
    { "id": "res",  "kind": "choice", "label": "Tick result", "options": ["Yes","No","N/A"], "style": "boxes" },
    { "id": "act",  "kind": "text", "label": "Actions to address", "width": 25 }
  ],
  "rows": [
    { "kind": "section", "text": "Site induction / toolbox", "color": "lilac" },
    { "kind": "task", "values": { "task": "Has a site induction been conducted?", "res": "Yes", "act": "" },
      "note": "", "children": [ … ] }
  ]
}
```

**Column kinds** (a fixed set, each with its own cell editor, PDF drawing and filter):

| Kind | Cell | Examples |
| --- | --- | --- |
| `text` | free text (the `main` column holds the item text) | Task, Actions to address, Comments |
| `check` | one checkbox | today's lists, Done |
| `choice` | pick one of the options, drawn as **boxes** (Yes/No/N/A), **circles** (a rating scale) or a **dropdown** | Yes/No/N/A, Not observed…Always |
| `status` | colored label from a fixed option set | Not started / In progress / Complete |
| `priority` | High / Medium / Low with colors | Priority |
| `date` | a date picker; prints as a blank line when empty | Start, End |
| `person` | short text | Assigned to |
| `number` | a number | Qty, Score |

**Row kinds:**
- `section` is a full-width band.
- `task` holds cells, a note and children (sub-steps).
- `note` is a full-width text row.

**Progress:** a row counts as "done" by the doc's done rule:
- the `check` column is ticked, or
- any `choice` is answered, or
- the status is the last option.

The rule is chosen per doc and defaults to whatever the template defines.

**v1 → v2 migration (lossless):**
- A v1 doc becomes `blocks: [title, checklist(columns: [main text, check]), pageBreak, checklist, …]`, with one table per v1 page.
- Headings become `section` rows, `note` stays a note, and children stay children.
- The validator reads **v1 and v2**. Export writes v2.
- Old share links and files keep opening.

## 2. Storage

- Move docs from localStorage to **IndexedDB**: two stores, `docs` and `assets`. Assets are shared by id and reference-counted.
- Use a tiny wrapper around `idb`-style promises, written in-house so there is no dependency.
- localStorage keeps only UI prefs.
- **One-time migration** on first load: read the `checkl:v1:*` docs, write them to IndexedDB, and keep the old keys for one release.
- **Upload pipeline:**
  - Accepted inputs: file input, drag-drop or paste, as PNG/JPEG/WebP/SVG.
  - Shrink in a canvas to about 1600 px on the long side, and save as WebP (JPEG as a fallback).
  - Strip metadata; SVGs are rasterized so no script can come along.
  - Size limit: 2 MB per image after shrinking.
- **Export and share:**
  - JSON export embeds the assets as base64.
  - Share links drop `assets` and show "images are not included in links".
  - Import re-creates the assets.

## 3. Paper renderer (one component for edit, view, print and preview)

- `PaperDocument` renders the blocks onto `.sheet` pages at real size (mm → px), with a zoom control: fit-width, 100% or 125%.
- **Pagination engine** (`core/layout/paginate.ts`), DOM-measured:
  1. Render blocks off-screen in a measurement column at the page's content width.
  2. Walk the blocks and fill sheets up to the content height, which is the page height minus margins, header and footer.
  3. Tables split between rows. Each continuation sheet repeats the column header row and continues the numbering. A section band never sits alone at the bottom of a sheet; it moves with its first row.
  4. Rows taller than a page fall back to splitting; this should be rare.
  5. Forced `pageBreak` blocks start a new sheet.

  It re-runs only for the changed block onwards (debounced, `requestAnimationFrame`), and uses a cache keyed by block id and width.
- Header and footer are rendered on each sheet, with "Page n of N", the date and fields filled in.
- **Themes** are CSS token sets in `theme.css` (`[data-paper-theme=classic|banded|minimal|grid]`): border style, band colors, header-row fill and fonts. The UI's neo-brutalism stays outside the sheet; **the sheet itself looks like paper**.

## 4. Paper editor (edit on the sheet)

The sheet is the editor. No boxes-in-cards UI in Edit mode any more.

- **Block insertion:** hover a gap → "+" menu, or type `/` in an empty text line, to insert any block type.
- **Selection:** clicking a block selects it, and a **context toolbar** floats above it with that block's controls. A **property panel** on the right (it replaces or shares the JSON slot) holds details: column type, options, widths, colors, numbering, image size.
- **Table editing, list-easy:**
  - Each cell is an auto-growing textarea or a typed control. No `contenteditable` rich text, which keeps things robust.
  - Keys: Enter = new row; Tab / Shift+Tab = next cell, or indent/outdent in the main cell (the current keys stay); Alt+↑/↓ moves a row; ↑/↓ moves between rows; Ctrl/⌘+Enter ticks.
  - The column header menu: rename, change type, options, width (drag the border), insert left/right, delete, hide in PDF.
  - Row menu: section band / task / note, color, delete, duplicate.
  - Paste from Excel or Sheets: tab-separated rows become rows and cells.
- **Header/footer editing:** click the header area of any sheet to edit the slots, and choose a logo from the assets.
- **Images:** upload, paste or drop; choose an existing asset or replace it.
- **Fill mode = View mode:** the same paper. Only answer cells (check, choice, status, date, text answers) can be edited; the structure is locked. Keyboard navigation and search carry over, rebuilt on top of the row and cell model.
- **Mobile:** the sheet is zoomed to fit width and stays read-only for structure. Tapping a row opens a bottom sheet for editing. Filling in works directly.

## 5. PDF v2 (pdfmake, the same plain-paper rules)

- Blocks map to pdfmake content:
  - `checklist` → `table` with `headerRows: 1`, so the header repeats across pages, plus `widths` from the column percentages.
  - Section rows → a `colSpan` row with `fillColor`. Choice boxes → canvas squares or circles. Status and priority → `fillColor` cells.
  - `fields` → a table without outer borders. `signature` → lines. `image`/logo → `image` with a dataURL. `split` → `columns`.
- Page `header`/`footer` functions render the slots, including `currentPage`/`pageCount`.
- Themes map to a small style table, so PDF, print and screen match.
- Helvetica's limits remain, and the Print fallback stays.

## 6. Templates

The gallery opens from "New" in the library: **Blank list** (today's style) plus the four the user picked. Each is a built-in v2 JSON file in `src/features/templates/*.json`.

| Template | Content |
| --- | --- |
| **Inspection (Yes/No/N/A)** | Title and logo slot; black instructions banner; fields Job no / Site / Date; table # / Task / Yes-No-N/A boxes / Actions; numbering `1. / a.`; signature block; footer "Page n of N"; theme classic |
| **Project tracker** | Fields Project name / Manager; table Task / Assigned to / Start / End / Priority / Status / Done; section rows Phase 1…4; theme grid (landscape) |
| **Assessment (rating scale)** | Purpose and instructions text; table Practice / Not observed / Occasionally / Frequently / Always as circles; Name and Date fields; theme minimal |
| **Banded onboarding** | Logo; `split` with a side text column and a table of colored section bands with checkboxes; theme banded |

"Save as template" is a later item. Templates are just docs, so later it means "duplicate and keep in a Templates list".

## 7. Everything else that must follow v2

- **Tool / MCP contract v2:** the full tool list, schemas, batch, assets and MCP extras are in **`mcp-tools-v2.md`**. One definition (`core/ai/tools.ts`) feeds the in-app chat providers and the `checkl-bridge` MCP server.

- **AI tools** (`core/ai/tools.ts`) get v2 tools:
  - `add_block`, `edit_block`
  - `add_column`, `edit_column`
  - `add_rows`, `edit_cell`, `set_header`/`set_footer`
  - `apply_template`
  - Text-only tools for images: they can place an existing asset, but never fetch from URLs.
- `outline()` grows to show columns and cells.
- The Gemini prompt and the AI chat system prompt describe v2.
- The JSON panel shows v2, with collapsible `assets`.
- **Search** indexes every text cell. Locations become "Page 2 · Section 3 · Row 4 · Actions".
- **Display settings** become the defaults for new columns. The checklist's own settings stay. Theme and page become new fields.
- `README`, `.knowledge` and tests all get updated, keeping the CLAUDE.md "format contract" rule, which now covers v2.

## Phases (each one shippable, the app keeps working)

| # | Phase | Size | Notes |
| --- | --- | --- | --- |
| 1 | **Model v2 + migration + IndexedDB storage + assets** — DONE (`features/format-v2.md`) | M | Validator for v1 and v2, serializer, `reviveDoc`, tree and table ops with tests. Today's UI runs on the v2 adapter (one check column). |
| 2 | **Paper renderer + pagination engine** (View mode and print first) | L | The biggest risk; build it early. Measurement tests in a browser. |
| 3 | **PDF v2** | M | The pdfmake table mapping, header/footer, images. |
| 4 | **Paper editor**: blocks, table columns and cells, header/footer, images | L | Replaces `features/editor`. Keyboard parity with today. |
| 5 | **Templates gallery** (the 4 + Blank) | S | Pure data plus a picker. |
| 6 | **AI tools v2 + prompts**, search v2, keyboard nav v2 | M | |
| 7 | Mobile polish, performance (large docs, 500+ rows), docs | S–M | |

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| **Pagination** (measuring, re-flowing on every keystroke) | Incremental re-flow from the changed block; debounce; cache measurements. A manual-break fallback if a doc is too complex. |
| Screen/PDF mismatch | One theme token table drives both. Golden tests compare the pdfmake definitions. Print uses the screen renderer. |
| Editing on paper on small screens | A bottom-sheet editor on mobile; full editing on desktop. |
| Storage migration | Keep the old localStorage keys for one release. Export a backup JSON before migrating, as a toast offer. |
| Scope creep toward Word or Canva | Fixed block and column sets, palette-only colors, no free positioning. Every new block needs a PDF mapping before it ships. |

## Open questions (decide during phase 1)

- Column width units: % of the table (simple, recommended) or mm?
- Max columns: 8 is suggested.
- Landscape per doc only, or per page? Per doc is suggested.
- Should `split` (the side column) be in v1 of the editor or later? It is needed by the Banded onboarding template, so phase 4.
