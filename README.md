# checkl

A checklist maker that runs entirely in the browser. No backend, no accounts, no server
storage: it builds to static files you can host anywhere. (The optional AI chat talks straight from
your browser to the AI provider you pick, with your own key.)

- **Tree editor**: nested checklist items with checkboxes, live inline editing and keyboard shortcuts.
- **Pages**: a checklist is split into pages; every page starts a new page in the PDF.
- **JSON format**: a documented format (v1) with a live two-way JSON panel.
- **AI chat** (✨ in the top bar): chat with an AI inside the app using **your own API key**. Pick the provider from a dropdown:
  - Google Gemini
  - Anthropic (Claude)
  - OpenAI
  - OpenRouter
  - Groq
  - Ollama on your own computer
  - any other OpenAI-compatible service
  - The AI reads and edits the open checklist live through tools: add, edit, move and remove items and pages, change settings, or replace the whole checklist.
  - Each answer can be undone with one click.
  - Requests go straight from your browser to that provider; there is no checkl server.
  - Without a key, the **AI prompt** flow still works: copy a prompt, paste it into Gemini, then import the JSON reply.
- **Export**: plain PDF download, JSON download, browser print, and share links.
- **Share links**: the whole checklist is compressed into the URL hash (`#c=...`). Nothing is uploaded.
- **Library**: checklists are autosaved in this browser (IndexedDB, with localStorage as fallback), opened from a
  "My checklists" dropdown with search in the top bar.
- **View / Edit modes**: a toggle in the top bar. View is read-only (tick boxes, export, page
  through). Edit shows the tree editor, the edit toolbar and the JSON side panel.
- **Layouts**: a three-way toggle. *List* shows every page as a card in one scroll.
  *Pages, vertical* shows PDF-viewer style paper sheets (A4 proportions) from top to bottom.
  *Pages, horizontal* shows the sheets side by side; move with a sideways gesture, Shift+wheel,
  the arrow keys or the side buttons.
- **Search** (View mode): a search box over the checklist's cached text with fuzzy matching
  ("kil" also finds "oil" and "fill"). Each result shows where it is, e.g.
  `Page 1 · Part 2 · Step 3.1`; picking one scrolls there and highlights it. Press `/` to focus.
- **Keyboard shortcuts** (desktop only, `?` button or `?` key for the list). In View mode:
  - ↑ / ↓ move between tasks.
  - Ctrl/⌘ + ↑ / ↓ jump to the previous or next unfinished task.
  - Ctrl/⌘ + Enter goes to the first unfinished task, and pressing it again clears the selection.
  - Space or Enter ticks the selected task, and E opens it in Edit mode.
  - Picking a search result selects it, so these keys work on it straight away.
  - Enter (with nothing selected), PgUp or Home go to the first task. PgDn or End go to the last.

  In Edit mode, the arrows, Enter, PgUp/PgDn and Home/End focus the first or last line without the mouse.
  - Esc clears the selection and the search (ticks are kept), and `/` opens search.

  Shortcuts and the help button are turned off on touch screens.
- **Settings** (gear icon in the top bar), with a live side-by-side preview of the screen and
  the paper version:
  - checkbox side and shape
  - step numbers (none, `1.`, `1.1`)
  - finished tasks (strike, fade, hide)
  - PDF/print ticks or blank boxes
  - sliders for font size, line height and row spacing

  Every setting applies to View, Edit, the PDF and print. Settings are saved **with the checklist**, so they travel in its JSON and share links. "Use as my default" makes them the browser default for checklists that have none.
- **Scrolling** is the browser's own, with no scroll library and no rubber-band bounce at the page edges.
- **JSON side panel** (Edit mode): collapses to a slim rail with an expand icon.

The UI uses a soft neo-brutalism style (thick ink borders, hard offset shadows, rounded
corners, pastel fills). The PDF and print output are deliberately plain: black text and empty boxes.

## Stack

| Part | Choice |
| --- | --- |
| UI | Svelte 5 (runes), TypeScript 6 |
| Build | Vite 8 (`base: './'`), pnpm |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) + one central theme file `src/styles/theme.css` |
| PDF | pdfmake 0.3 with the built-in Helvetica font, lazy-loaded on export |
| Font | `@fontsource-variable/space-grotesk` (self-hosted, no CDN) |
| Tests | Vitest (pure logic only) |

## Getting started

```sh
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # vitest unit tests
pnpm check        # svelte-check + tsc
pnpm build        # static output in dist/
pnpm preview      # serve dist/
```

## Folder layout

```
src/
  main.ts                 boot: font, theme.css, app.init(), share-link route, mount
  App.svelte              shell only: top bar (library, mode + layout toggles, edit toolbar), main view, JSON panel, dialogs
  styles/theme.css        THE design system: color/font/radius/shadow tokens + primitives
  types/                  ambient module declarations (pdfmake Helvetica font file)
  core/                   shared code, no feature imports allowed here
    model/                types, validate (+ reviveDoc), extract, tree ops, serialize, search (index + fuzzy), numbering (step labels), tests
    model/v2/             format v2 (table checklists): types, migrate v1↔v2, validate, serialize, ops, progress, importAny
    assets/               image shrinking + IndexedDB asset store
    state/                store.svelte.ts (doc, undo, autosave), ui.svelte.ts (mode/layout prefs), storage.ts, welcome.ts
    ui/                   Icon, Dialog (native <dialog>), Toasts, FloatMenu (top-layer dropdown), AssetImage, PageLayout (list / paper sheets), ProgressBar, scroll.ts (native scroll helpers)
    utils/files.ts        slugify, download Blob/text, clipboard copy
    ai/tools.ts           AI tool contract (declarations + executor), shared by chat and the planned bridge
  features/               one folder per feature, public API in index.ts
    editor/               Editor, DocHeader, PageCard, ItemNode (recursive), Checkbox
    table-editor/         TableEditor, TableBlock, Cell, ColumnMenu, RowMenu, TableJsonPanel, PageSetupDialog, SlotEditor, tableView.ts, tableKeys.ts (table checklists, v2)
    library/              LibraryMenu ("My checklists" dropdown with search)
    viewer/               Viewer, ViewPage, ViewItem, SearchBox, jump.svelte.ts, keyboardNav.svelte.ts (read-only mode, search, keyboard nav)
    settings/             SettingsDialog (display options, stored in ui.settings)
    help/                 HelpDialog (keyboard shortcuts)
    json-panel/           JsonPanel (live two-way JSON)
    ai-import/            PromptDialog, ImportDialog, geminiPrompt.ts (copy-prompt flow)
    ai-chat/              ChatPanel, chat.svelte.ts, systemPrompt.ts, providers/ (gemini, openai-compatible, anthropic, registry)
    export/               PdfDialog, pdf.ts (pdfmake), PrintView, print.ts, ExportButtons; tableExport.ts + tablePdf.ts + TablePaper.svelte (table checklists)
    share/                ShareDialog, ShareBanner, link.ts (encode/decode), hashRoute.ts
```

Import aliases: `$core/*` and `$features/*` (set in both `vite.config.ts` and `tsconfig.app.json`).

## JSON format (v1)

```json
{
  "version": 1,
  "title": "Trip prep",
  "description": "optional",
  "settings": { "checkSide": "right", "numbering": "steps", "fontSize": 15 },
  "pages": [
    {
      "title": "Before (optional)",
      "items": [
        { "text": "Documents", "type": "heading" },
        { "text": "Passport", "note": "optional", "children": [{ "text": "Check expiry" }] },
        { "text": "Lock door", "checked": true }
      ]
    }
  ]
}
```

- `type` is `"task"` (default, has a checkbox) or `"heading"` (group label, no checkbox).
- Max nesting depth is 6.
- `settings` is optional and holds the checklist's own look. Any of these keys can be set:
  - `checkSide`: `left` or `right`
  - `checkShape`: `square` or `round`
  - `numbering`: `none`, `numbers` or `steps`
  - `doneStyle`: `strike`, `dim` or `hide`
  - `exportTicks`: `show` or `blank`
  - `fontSize`: 12–24
  - `lineHeight`: 1.1–2.2
  - `rowSpacing`: 0–18

  The checklist's values override the browser's defaults. Bad or unknown keys are dropped with a warning.
- Import is lenient: it strips code fences and prose, removes trailing commas, accepts
  plain-string items, and wraps a top-level `items` array into one page. Every fix is listed as a warning.

## Deploy

`pnpm build` produces `dist/`, a static site with relative asset paths. It works on any
static host or sub-path (GitHub Pages, Netlify, Cloudflare Pages, a plain folder). There is
no routing: share links use the URL hash, so no SPA fallback config is needed. No deploy is set up yet.

## Known quirks

- The PDF uses the standard Helvetica font (Windows-1252 characters only). Emoji are
  dropped and other unsupported characters become `?`. The PDF dialog warns about this and
  offers **Print > Save as PDF**, which keeps every script.
- Library data lives only in this browser's `localStorage`. Clearing site data deletes it.
- Very long share links (over 8000 characters) can be cut off by some chat apps. The share dialog warns about this.
