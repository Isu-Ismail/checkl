# Session Handoff

_Last updated: 2026-12-31_

## State of the project

- v1 of the checklist maker is built, plus table checklists (phases 1–3 and table shortcuts). `pnpm test` (94 tests), `pnpm check` (0 errors, 0 warnings) and `pnpm build` all pass.
- A git repo is initialized, but **nothing is committed yet**.
- Not deployed anywhere.
- **Not yet clicked through in a real browser.** The Chrome extension was not connected. The only check: the dev server on :5173 (started by the user) served every module with HTTP 200, and the Tailwind theme, primitives and container-query utilities were generated.

## What's in place now

- Svelte 5 + Vite 8 + TypeScript + Tailwind v4. Feature folders:
  - `src/core/{model,state,ui,utils}`
  - `src/features/{editor,viewer,library,json-panel,ai-import,export,share}`
- Central design system in `src/styles/theme.css`. Components have no `<style>` blocks.
- **Top bar** (one row): logo, "My checklists" dropdown (search, list, duplicate/delete, New), Edit tools when editing (undo/redo, AI prompt, Import), then the View/Edit toggle and the layout toggle (List / Pages vertical / Pages horizontal). On phones it stays one row (latest fix, after the user reported it wrapping into two rows at 393 px): edit tools and layout go into a `⋯` menu, and the library button stretches and truncates.
- **View mode**: read-only `Viewer`. You can tick boxes, export and turn pages. There is no JSON panel and no edit controls.
- **Compact title card** (latest session): in both modes the top card shows the title and description, the progress bar, and icon-sized export buttons. In View mode the search box sits inside this card. Spacing is fluid from phones to large monitors (`px-gutter`, `max-w-read`, `w-sheet`, root font clamp in `theme.css`).
- **Table shortcuts and phase 3** (latest change):
  - Shortcuts: the full key map is in `table-editor/tableKeys.ts`, with tests and a Help dialog section.
    - The user asked for Ctrl+Tab for sub-rows. Browsers reserve it, so Tab / Shift+Tab in the row text indent / outdent, and Shift+Enter adds a sub-row.
    - Ctrl+Enter marks done, Ctrl+D duplicates, Ctrl+]/[ indent/outdent, Ctrl+Shift+1/2/3 set the row type, Ctrl+Shift+Backspace deletes.
    - Arrows, PgUp/PgDn and Esc move between cells and rows.
  - Phase 3:
    - The Page setup dialog has paper, orientation, margins, and header and footer slots (text, logo, page number, date, title, fill-in field).
    - Title logo, image blocks.
    - All of these in the PDF (real page numbers, WebP converted to PNG) and in print (repeating `<thead>`/`<tfoot>`, no page numbers).
    - New: `core/ui/AssetImage.svelte`, `assetPdfDataUrl` and `pickImage` in `core/assets/assetStore.ts`, `export/slots.ts`, `export/SlotRow.svelte`.
    - `tables.json` now has a header and footer.
  - Checked so far: `tables.json` with a header logo rendered to a 4-page PDF in Node, with the header and footer and "Page n of 4" on every page.
  - Not tried in a browser:
    - uploading images (shrink, IndexedDB)
    - the logo in print
    - repeating print headers in Chrome and Firefox
    - every shortcut, especially Tab in the row text and Ctrl+D overriding the browser's bookmark key
- **Table checklists, phase 2**: PDF and print for tables.
  - What's built:
    - `features/export/tableExport.ts` (shared paper data), `tablePdf.ts` (pdfmake, header row repeated, rows never split), `TablePaper.svelte` (print, `<thead>` repeats, landscape named page).
    - The PDF dialog is kind-aware: Portrait/Landscape and paper size are saved in `doc.page`, and the answers option reads "Show my answers / Blank form".
    - The table header card has PDF, JSON and Print. Ctrl+P on a table now prints the table (the old leftover is fixed).
    - Row flattening moved to `core/model/v2/lines.ts`.
    - Theme tokens `print-fill` and `print-line`.
  - Checked so far: a real 4-page PDF rendered in Node. Its text extraction shows the header row repeated on page 2. **Not looked at visually** (no PDF renderer installed), and print is not tried in a browser.
- **Table checklists, phase 1** (`plans/table-editor.md`, `features/table-editor.md`):
  - **Plan change by the user:** the WYSIWYG paper-editor plan is dropped. The list editor stays as it is, and tables are a second doc kind with their own editor. The old plan is in `plans/paper-editor-old.md`.
  - `app.kind` is `list` or `table`, and `app.table` holds a `DocV2`. Undo, autosave and the pagehide backup use `app.snapshot()`.
  - Library: "List" / "Table" new buttons, and a table icon on table entries.
  - Under the list editor: "Copy as table".
  - Import: rich v2 files open as tables (`parseImport`).
  - Settings apply to tables too.
  - The editor (`features/table-editor`):
    - typed columns (8 kinds) with a column menu
    - row menu: sub-rows, section/note rows, colors, notes
    - cells fillable in View mode too
    - row numbering 1 / 1.1 / 1a
    - text/heading/banner blocks, page breaks, add bar
    - JSON panel (v2), JSON download
  - New `core/ui/FloatMenu.svelte`: an HTML-popover dropdown that isn't clipped by the table scroll. `.float-menu`, `.grid-table`, `.cell-input` and `.choice-group` are in `theme.css`, plus a `table` icon.
  - Hidden for tables for now: AI prompt and chat, share, layout toggle.
  - **Not tried in a real browser** (the Chrome extension was not connected). All new modules serve HTTP 200 from :5173. To check:
    - Popover placement and closing in Firefox and Chrome.
    - Tab/arrow movement between cells.
    - Undo after cell clicks.
    - The wide table scrolling on phones.
    - "Copy as table" on `check.json`.
    - Importing the inspection-style v2 file.
    - Reloading keeps the table and its `kind`.
  - Earlier, phase 1 of the old plan (still used): the v2 format library (`core/model/v2`), IndexedDB storage (`docStore.ts`, `db.ts`, pagehide backup, migration from localStorage, localStorage fallback) and the image asset store (`core/assets`). The first IndexedDB migration in a real browser is also still untested.
- **Multiple AI providers**: the chat setup has a provider dropdown with Gemini, Anthropic (official SDK, lazy chunk), OpenAI, OpenRouter, Groq, Ollama and Custom OpenAI-compatible. Each provider keeps its own key, model and URL, and "Load models" fills the picker. **None of them has been tried with a real key yet**; there are mocked-stream tests for all three adapters.
- **In-app AI chat** (plan Phase 2): an ✨ AI chat panel that talks to Gemini straight from the browser with the user's own key.
  - Tools are in `core/ai/tools.ts`: read, find, replace, items, pages, info and settings.
  - Responses stream in, and each answer is one undo step with its own Undo button.
  - The CLAUDE.md "no backend" rule was reworded to allow only user-started calls to the AI provider.
  - **Not yet tried with a real key.** The provider is tested with mocked fetch only. See `.knowledge/features/ai-chat.md`.
- **Settings saved with each checklist** (plan Phase 1): the JSON has an optional `settings` block. `effectiveSettings()` = browser defaults overridden by the checklist. The Settings dialog edits the open checklist and has "Use as my default" and "Reset to my defaults". Export, share links, the JSON panel and the Gemini prompt all include settings. See `settings.md`.
- **Typography settings and live preview** (earlier change): the Spacing/Text-size presets are replaced by sliders for font size (px), line height and row spacing (px), applied through CSS variables. Settings is now a wide dialog with a live Screen and PDF/print preview. The PDF uses the same numbers (`exportMetrics`), a real line height, and notes aligned under the text. Fixed: Compact/Comfortable had no effect in the viewer, because layered CSS lost to the `py-*` utilities. Print and the preview share `export/PaperDoc.svelte`.
- **Keyboard shortcuts** (earlier change, desktop only): View-mode task navigation, a `?` help button and the `?` key opening the shortcuts dialog. They are off on touch screens. Latest: top/bottom jumps in both modes. In View, Enter with nothing selected, PgUp or Home go to the first task, and PgDn or End to the last. In Edit, with no line focused, ↓/Enter/PgUp/Home focus the first line and ↑/PgDn/End the last, and PgUp/PgDn inside a line do the same. Earlier: a picked search result becomes the keyboard selection, and the new `E` key edits the selected task in Edit mode. Before that, moving up was fixed to scroll too: `keepInView` accounts for the sticky header (latest fix). A plain gray footer line was also added. Earlier tweak: Esc now clears the selection and the search (text, dropdown, focus, highlight) and keeps ticks, and Ctrl/⌘+Enter toggles between the first unfinished task and no selection. See `.knowledge/features/keyboard.md`.
- **Settings**: a gear icon in the top bar opens a dialog with checkbox side, checkbox shape, step numbers, finished-task style, spacing and text size. All of them now apply to the PDF and to print too. The latest fix: before it, the PDF used only side and numbering and print used none. A new `exportTicks` setting (Show my ticks / Blank boxes) replaces the old PDF-only checkbox and is shared with print. See `.knowledge/features/settings.md`.
- **Search in View mode**: a fuzzy search box over a cached text index. Each result shows `Page · Part · Step`, and picking one scrolls there and highlights it. See `.knowledge/features/search.md`.
- **Edit mode**: tree editor with keyboard shortcuts, pages, split/merge, notes, headings, undo/redo, and the JSON side panel. The panel collapses to a rail with an expand icon at 1280 px and wider. Below that it is a drawer, closed by default, with a backdrop. This is the latest fix: before it, the panel covered the editor on phones and could not be reopened after collapsing. Toggles are in the edit toolbar and the `⋯` menu.
- **Layouts** (replaces the notebook "Book" layout): `core/ui/PageLayout.svelte`, used by both modes.
  - List: cards in one scroll.
  - Pages, vertical: PDF-style A4 sheets, top to bottom.
  - Pages, horizontal: sheets side by side, moved with sideways gestures, arrow keys or the side buttons.
  - The ruled notebook lines are removed.
- **Scrolling** (latest change): Lenis is removed. It wasn't smooth in Firefox, so the user asked for normal browser scrolling. Scrolling is now native with no overscroll bounce (`overscroll-behavior: none`), and the header has no `backdrop-blur`. Helpers are in `core/ui/scroll.ts`.
- Mode, layout, direction and JSON-panel state are saved in `checkl:v1:ui`. A share link opens in View mode, and "New checklist" switches to Edit mode.
- Library in localStorage with autosave, and a welcome checklist on first run.
- AI prompt and Import dialogs, plain PDF (pdfmake with Helvetica), Print fallback, share links in the URL hash.

- Dialog close buttons (`core/ui/Dialog.svelte`, used by every dialog) turn soft red (`coral`, via `.icon-btn-danger`) on hover, not yellow, as the user asked.

- `tables.json` (project root): a sample **table checklist (format v2)**, "Building site safety and closeout", for testing the table editor, PDF and print. It is A4 landscape, with three parts split by page breaks:
  - an inspection table: Yes/No/N/A boxes, priority, owner, due date, 1/a numbering
  - a closeout tracker: custom status options ending in "Signed off", custom priorities, a cost number column, and a column hidden in the PDF
  - an assessment: 1-5 circles and a Reviewed checkbox
  - Also coloured section bands and rows, notes, sub-rows, coloured banners, info fields and signature lines.
  - It imports as a table with no errors or warnings. Sample data, not app code.
- `check.json` (project root): a 3-page sample "Website design review" checklist in format v1, made at the user's request for testing import, pages, search, numbering and PDF. It passes `parseChecklistText` with no errors or warnings. It is sample data, not app code.

## Known open items

- **Table checklists plan** (phases 1–3 done, **phase 4 next**: templates with a picker on New table): `.knowledge/plans/table-editor.md`. Then AI/MCP tools (`plans/mcp-tools-v2.md`, table subset), then search/share/mobile.

- **Plan:** `.knowledge/plans/ai-chat-and-doc-settings.md`.
  - Phase 1: DONE.
  - Phase 2: DONE.
  - Phase 3: an optional local `checkl-bridge` (MCP + WebSocket + ACP).
  - The CLAUDE.md rule was reworded with Phase 2.

- Manual browser QA, not done yet. Check:
  - The dropdown: outside click, Escape, delete inside the menu.
  - View/Edit switching.
  - Scrolling in Firefox and Chrome: plain, no bounce at the top or bottom.
  - Horizontal sheets: sideways scrolling, arrow buttons, editing inside a 600 px sheet.
  - The JSON rail collapsing and expanding.
  - Keyboard: arrows, Ctrl+arrows (unfinished only), Ctrl+Enter, Space, Esc, `/` and `?` in View mode, in all three layouts and with Hide on. The help button should be hidden on phones and touch screens.
  - AI chat with a real key for each provider (Gemini, Claude, OpenAI, OpenRouter, Groq, Ollama). For each:
    - Do browser calls get through (CORS)?
    - Does the model list load?
    - Do tool calls change the checklist?
  - Also with a real Gemini key:
    - The model list loads, a new checklist gets created, and an edit by "Page 1 · Part 2 · Step 3" works.
    - Undo an answer, Stop mid-stream, and check the error text for a bad key or model.
    - Check the drawer on phones and that the JSON panel and chat swap correctly.
    - Confirm thought-signature round trips work on Gemini 3+ models.
  - Checklist settings: change a setting on one checklist, switch to another (it keeps its own look), share a link (the look travels with it), edit `settings` in the JSON panel, and check undo after a slider drag.
  - Settings sliders: font size, line height and row spacing in View, Edit, the preview, a downloaded PDF and the print preview. Also check that an old saved `density`/`textSize` converts to the sliders.
  - Settings: every option in both modes, including checkbox right plus the editor toolbar order, step numbers, Hide in View, and the PDF and print preview with each setting, including round boxes, Hide and Blank boxes.
  - Search: the results dropdown, keyboard navigation, the jump landing below the header in all three layouts, and the highlight.
  - The JSON panel sticking under the two-row header.
  - Keyboard flows in the editor.
  - PDF download and page breaks.
  - A share link round trip.
  - Phone width (375 px), tablet, 1440 px, and a 2560 px monitor: card padding, header wrapping, sheet widths.
- Decision to confirm with the user: View mode still allows **ticking boxes** (I treated ticking as using the checklist, not editing it). If they want View fully frozen, disable the inputs in `features/viewer/ViewItem.svelte`.
- Deferred: Markdown export/import, dark theme, drag-and-drop reordering, custom PDF fonts for non-Latin scripts, PWA/offline. Hosting is not chosen yet.

## Next agent: what to check

1. Run `pnpm dev` and go through the QA list above.
2. Make the first commit once the user agrees.
3. When the user picks a host, add deploy config and update README "Deploy".

## How to use this file

Overwrite this file each session — it's current state, not a changelog. Use `git log` for
history; don't let this turn into a numbered step-by-step log.
