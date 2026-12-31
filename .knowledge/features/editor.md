# Editor (`src/features/editor/`) and viewer (`src/features/viewer/`)

The editor is shown only in Edit mode. In View mode `features/viewer` renders the same doc read-only: ticking boxes works, and empty rows are hidden.

- `Editor` → `DocHeader` (title, description, `ProgressBar`, `ExportButtons`) + `PageLayout` of `PageCard`s
  (a "page break" divider between pages in scroll layout), then "Add page".
- `ItemNode` is recursive (it imports itself). Row toolbar order: add below, add child, up, down,
  outdent, indent, note, heading toggle, scissors ("start a new page here", top-level rows
  with index > 0 only), delete.
- The toolbar shows on `group-hover` and `group-focus-within`. It calls `preventDefault` on
  `mousedown` so the text input keeps focus. Without that, Safari hides the toolbar before the click lands.
- Keyboard in the item input:
  - Enter: new row below.
  - Ctrl/Cmd+Enter: toggle done.
  - Tab / Shift+Tab: indent / outdent.
  - Alt+Up / Alt+Down: move the row.
  - Up / Down: focus the previous / next row.
  - Backspace on an empty leaf row: delete it.
  - PgUp / Ctrl+Home: first line. PgDn / Ctrl+End: last line.
  - Esc: blur the input. With no line focused, ↓/Enter/PgUp/Home focus the first line and ↑/PgDn/End the last (`keyboardEdit.ts`).
- Parent checkboxes are **independent** (the user chose this). There is no automatic tri-state.
- Tree rules (`core/model/tree.ts`):
  - Outdent places the item right after its parent. Later siblings stay with the parent.
  - Move up on the first top-level row of a page moves it to the end of the previous page. Move down on the last row moves it to the start of the next page.
  - Indent is refused when it would exceed `MAX_DEPTH` (6).
  - Deleting the last page replaces it with an empty page.
- Deleting a row or a page has no confirm dialog. Undo is the safety net. Page delete shows a toast with Undo, which calls `app.undo()`.
