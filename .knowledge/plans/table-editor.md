# Plan: table checklists (separate editor)

_Status: **phases 1–3 done** (2026-12-31), plus a full keyboard map for tables. Replaces the earlier WYSIWYG "paper editor" plan, which is kept for reference in `paper-editor-old.md`._

## The decision (user, 2026-12-28)

Don't redefine the whole app around one paper model. Instead:
- **Keep the list editor exactly as it is**: v1 format, tree editor, viewer, PDF, AI tools, search.
- **Add table checklists as a second kind of doc** with their own editor (`features/table-editor`).
- The table kind uses **format v2** (`core/model/v2`, built in the old plan's phase 1), restricted to the simple parts.

Defaults chosen when the user said "ok start" without answering the open questions:
- One table doc can hold **several tables, with headings, text and page breaks** between them.
- **Header and footer with a logo** stay in the plan (phase 3).
- The format stays **`"version": 2`**. A library entry has `kind: 'table'`.

## Why

- Much less risk: nothing the list editor does changes.
- No custom pagination engine. pdfmake tables repeat their header row on each page by themselves.
- Cost: two editors to maintain, and search, keyboard and AI tools need a table version.

## Phases

1. **Done.** Library kinds, plus the table editor:
   - columns (8 types, options, look, width, order)
   - rows (sub-rows, sections, notes, colors)
   - cells, JSON panel, import, "Copy as table"
2. **Done.** Table PDF (`features/export/tablePdf.ts`, `headerRows: 1`, `dontBreakRows`) and print (`TablePaper.svelte`, `<thead>` repeats). Both draw from `tableExport.ts`. Orientation is set in the PDF dialog.
3. **Done.** The Page setup dialog has paper, orientation and margins, plus header and footer. Each header and footer has three slots holding text, logo, page number, date, title or a fill-in field, and can be set to "first page only". The plan also covers a title logo and image blocks, in the PDF (`images` data URLs, WebP converted to PNG), in print (outer `<thead>`/`<tfoot>`) and in the editor.
4. Templates: Inspection (Yes/No/N/A), Project tracker, Assessment (rating scale), Banded onboarding. Template picker on "New table".
5. AI and MCP tools for tables (`plans/mcp-tools-v2.md`, trimmed to the table subset), and the Gemini prompt for v2 tables.
6. Search and keyboard help for tables, share links for tables, and mobile polish (card layout per row below `sm`).

## Not planned now

- WYSIWYG A4 editing and auto-flow pagination on screen.
- Free-form blocks (fields, image, signature, split). They are kept in the data if a file has them and show as a placeholder. They can come back as simple add-ons later.
