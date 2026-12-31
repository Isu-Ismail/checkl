# Architecture

## Layers

```
main.ts ──> core/state (app store) ──> core/model (pure logic)
   │
   └──> App.svelte ──> features/* (UI + feature logic) ──> core/*
```

- `core/model`: pure TypeScript with no Svelte or DOM code, and fully unit-tested. It holds types, validation, LLM-text extraction, tree operations and serialization.
- `core/state`: one store object, `app` (`store.svelte.ts`), built on Svelte 5 runes.
- `core/ui`: generic UI pieces (Icon, Dialog, Toasts).
- `features/<name>`: one folder per feature. Its public API is exported from `index.ts`. `core` never imports from `features`.

## Data model

> **Format v2** (paper forms: blocks, typed columns, header and footer, assets) lives in `core/model/v2/`. The UI still edits **v1 in memory** until the paper renderer and editor land. See `.knowledge/features/format-v2.md`.

There are two shapes (see `core/model/types.ts`):

- **JSON shape** (`ChecklistJson`): the import/export contract. Fields are optional and there are no ids.
- **In-memory shape** (`ChecklistDoc` > `Page` > `Item`): every field is present, and each page and item has a generated `id`. `Item.children` gives the nesting.

Conversions:

- `validateDoc` / `parseChecklistText`: JSON shape to in-memory. Lenient: they return `{doc, errors, warnings}` and a doc only when there are no errors. New ids are generated.
- `reviveDoc`: our own saved data to in-memory. It keeps ids and empty rows and does no strict checks. Use it for `localStorage`.
- `toExportJson` / `stringifyDoc`: in-memory to the JSON shape. They strip ids and default values. `includeProgress: false` also drops `checked`.

Do not use `validateDoc` on internal data. It drops empty rows, which the editor creates all the time.

## State (`core/state/store.svelte.ts`)

- `app.doc` is a deep `$state` proxy. Components `bind:value` straight to `item.text`, `page.title` and so on.
- Structural changes call methods on `app` (`indent`, `moveUp`, `splitPageAt`, ...). These wrap `core/model/tree.ts` operations in `app.act(fn)`, which commits the history before and after, so each change is one undo step.
- One `$effect.root` watches `JSON.stringify(app.doc)`. It drives two things:
  - **Undo history**: snapshots are debounced by 400 ms and capped at 100. Undo replaces `app.doc` with the parsed snapshot, which keeps the ids.
  - **Autosave**: debounced by 300 ms, and only when `mode === 'local'`. It also flushes on `pagehide` and when the tab is hidden.
- `app.mode` is `'local'` (a library entry, `currentId` set) or `'shared'` (opened from `#c=`, not saved, `currentId = null`).
- Focus after an operation: `app.focusItem(id)` waits for `tick()`, then queries `[data-item-input="<id>"]` and focuses it (the browser scrolls it into view).

- **Two doc kinds.** `app.kind` is `'list'` (v1 in `app.doc`) or `'table'` (format v2 in `app.table`, edited by `features/table-editor`). `app.snapshot()` serializes whichever is open, and history, autosave and undo use it. Tables use `app.actTable(fn)`. Library entries carry `kind: 'table'` (missing = list). See `features/table-editor.md`.

## UI preferences (`core/state/ui.svelte.ts`)

- `ui.mode`: `'view' | 'edit'`. `ui.layout`: `'scroll' | 'pages'`. `ui.direction`: `'vertical' | 'horizontal'` (only used by `pages`). `ui.jsonOpen`. All are persisted in `checkl:v1:ui`.
- `ui.setView(layout, direction)` drives the three-way layout toggle.
- Mode switches made by the app itself: `newChecklist` switches to edit, and `openShared` (a share link) switches to view.
- This mode is not the same as `app.mode` (`local`/`shared`, which says where the doc comes from).

### Storage (IndexedDB, with localStorage fallback)

- `core/state/docStore.ts` (`docStore`) is the only place docs are saved:
  - **IndexedDB** database `checkl` v1 (`core/state/db.ts`, a small in-house wrapper) with three stores: `docs` (id → doc JSON string), `assets` (id → `{id, mime, w, h, name, blob}`) and `meta` (`index`, `migratedFromLocalStorage`).
  - When IndexedDB is unavailable (blocked or private mode), it falls back to the old localStorage keys `checkl:v1:index` and `checkl:v1:doc:<id>`.
- The store stays **synchronous**:
  - `await app.init()` in `main.ts` calls `docStore.load()`, which reads every doc into an in-memory cache once.
  - Reads come from the cache. Writes update the cache, then persist to IndexedDB in the background (a single queue, in order).
  - Persist errors call `storageFailed()` (a toast, and `storageOk = false`).
- **Pagehide safety:** IndexedDB writes may not finish while a tab closes. So on pagehide or hidden, the store writes the open doc synchronously to `checkl:v1:pending`. The next `load()` restores it, then deletes it.
- **Migration:** on the first IndexedDB load, the localStorage docs and index are copied in. The old keys are **kept for one release** as a safety net; remove them in a later version.
- `checkl:v1:current` (last open id), `checkl:v1:ui` and `checkl:v1:ai*` stay in localStorage (`core/state/storage.ts`, every call in try/catch).
- **Image assets** (`core/assets/assetStore.ts` + `image.ts`):
  - Uploads are shrunk to 1600 px, re-encoded (WebP, then PNG or JPEG), stripped of metadata, and capped at 4 MB in / 2 MB stored. SVG is rasterized.
  - Bytes are stored in the `assets` store. The page shows them through object URLs (`assetUrl`), exports read them back as base64 (`assetBase64`), and `collectUnused(used)` cleans up assets no doc uses.
  - No UI shows images yet (table editor phase 3: header/footer logo).

## UI shell (`App.svelte`)

- Top bar, one row: logo, `LibraryMenu` dropdown, Edit tools (Edit mode only: undo/redo, AI prompt, Import; labels hide below `xl`), then on the right the View/Edit toggle and the three-way layout toggle (`.segmented`). The row never wraps:
  - Below `md` the edit tools move into the `⋯` `MoreMenu` (`core/ui/MoreMenu.svelte`, rows styled with `.menu-item`/`.menu-label`).
  - Below `sm` the layout toggle moves into the same menu, and the View/Edit labels collapse to icons.
  - On phones the library button stretches (`flex-1`) and truncates the title.
- Main area: for a table doc, `TableEditor` (both modes; the JSON panel becomes `TableJsonPanel`, and AI, layout and PDF controls are hidden). Otherwise `Viewer` (View mode) or `Editor` (Edit mode). Both render their pages through `core/ui/PageLayout.svelte`:
  - `scroll` (List): page cards in one column with "page break" dividers (editor).
  - `pages` + `vertical`: `.sheet` paper sheets (A4 aspect ratio as a minimum, they grow with content), with "Page n of N" under each.
  - `pages` + `horizontal`: a strip of sheets with a fixed width that grow with content. The strip (`data-sheet-strip`) scrolls natively with `overscroll-x-contain`: a sideways gesture or Shift+wheel moves it, and the normal wheel scrolls the page. The Left/Right keys (ignored in inputs) and the side buttons call `scrollSheets` to move one sheet.
  - Inside sheets, page cards are drawn without their card frame (`flat`).
- JSON panel (Edit mode):
  - **1280 px and wider**: a sticky column below the header. Open or collapsed is remembered (`ui.jsonOpen`), and when collapsed it becomes a 48 px rail with an expand icon.
  - **Below 1280 px**: a drawer (`drawerOpen` in `App.svelte`, not persisted, closed by default) with a backdrop, so it never covers the editor on phones or tablets. It closes when the screen crosses 1280 px or the app leaves Edit mode.
  - Toggles: the code-icon button in the edit toolbar (md+), "JSON panel" in the `⋯` menu (below md), and the collapse icon in the panel header. All of them call `toggleJson()`.
  - The header height is measured (`bind:clientHeight`) and passed in as `--header-h`.
- Scrolling is native. Lenis was tried and removed: it felt choppy in Firefox, which adds its own smooth scrolling on top.
  - `html, body { overscroll-behavior: none }` in `theme.css` turns off the rubber-band bounce.
  - The sticky header uses a solid background, not `backdrop-blur`, because blur over scrolling content is expensive to repaint in Firefox.
  - `core/ui/scroll.ts` has `scrollToElement` (search jumps) and `scrollSheets` (horizontal strip). Both use native `scrollTo`/`scrollBy`, smooth unless the user prefers reduced motion.
- Footer: one line of small gray text (`text-xs text-muted`, no divider) at the bottom of `<main>` in both modes.
- View mode is read-only except for ticking boxes. Undo shortcuts are active only in Edit mode.
- Dialogs use the native `<dialog>` element (`core/ui/Dialog.svelte`, `bind:open`).
- `PrintView` is hidden on screen (`hidden print:block`). The shell has `print:hidden`.
- Global Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y work only when focus is not in an input. Inside an input, the browser's own text undo applies.

## Display settings

See `.knowledge/features/settings.md`. In short: `ui.settings` becomes `data-*` attributes on `<main>`, and `theme.css` rules use them to style the hook classes (`.item-row`, `.item-check`, ...). Step numbers come from `core/model/numbering.ts` and reach the item components through `core/ui/stepContext.ts`.

## Styling

`src/styles/theme.css` is the only stylesheet:
- Tailwind v4 `@theme` tokens. The palette is reset with `--color-*: initial`. Colors: cream, surface, surface-2, ink, ink-soft, muted, lemon, mint, blush, lilac, azure, coral, error-wash, warn-wash, lemon-wash, print-muted, white, black. Also `shadow-brutal(-sm|-lg)`, `rounded-soft(-sm)`, `font-sans` and `font-mono`.
- `@layer components` primitives: `.card .btn .btn-{lemon,mint,blush,lilac,azure,coral,ghost,sm} .icon-btn(-danger) .field .inline-edit .label .hint .chip .badge .check/.check-box .issues(-error|-warn) .progress-track/.progress-bar .segmented .popover .sheet .dialog`.
- The editor rows respond to their page's width through container queries (`@container` on PageCard, `@max-2xl:` in ItemNode), so they also wrap correctly inside a narrow paper sheet.
- Components have no `<style>` blocks.
- **Responsive sizing** is fluid and lives in `theme.css`:
  - `--spacing-gutter` (`px-gutter`): page side padding, `clamp(12px, 2.6vw, 64px)`.
  - `--container-read` (`max-w-read`): reading column width, `clamp(720px, 58vw, 1120px)`.
  - `--container-sheet` (`w-sheet`): width of a side-by-side paper sheet, `clamp(300px, 34vw, 760px)`.
  - Root `font-size`: `clamp(15px, 0.2vw + 13.5px, 18px)`, so the whole UI scales slightly on big monitors.
  - Use these tokens instead of fixed pixel widths. Breakpoint tweaks (`sm:` … `2xl:`) are for card padding only.

## Build / deploy

- Vite with `base: './'`, so the build works from any sub-path.
- pdfmake (about 850 KB) and the Helvetica font container (24 KB) are dynamic imports. They become separate chunks that load only on PDF export. `chunkSizeWarningLimit` is 900 for that reason.
- Aliases `$core` and `$features` are defined in `vite.config.ts`, with matching `paths` in `tsconfig.app.json`.
- Tests: `vitest` with the node environment and `src/**/*.test.ts`. Node 26 provides `CompressionStream`, so the share link tests run without polyfills.
- No hosting has been configured yet.
