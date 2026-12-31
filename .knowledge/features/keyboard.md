# Keyboard shortcuts

Shortcuts only work on keyboard-and-mouse devices.
- `core/ui/keyboard.ts` → `hasKeyboard()` checks `(pointer: fine) and (min-width: 768px)`. On touch screens and phones the View-mode navigation and the `?` key are off.
- The `?` button in the top bar uses `max-md:hidden pointer-coarse:hidden`.
- `isTyping(target)` makes shortcuts ignore key presses in text fields and dialogs. Checkboxes and radios do not count as text fields.

## View mode (`features/viewer/keyboardNav.svelte.ts`)

- `nav.cursorId` is the selected task. `ViewItem` adds `.kb-cursor` (lilac ring, `theme.css`) to it, and ticking a box with the mouse also selects it.
- Navigation walks the **rendered** rows (`[data-view-task]`, with `data-done`) in DOM order. So it follows the current layout and skips rows hidden by Settings → Finished tasks → Hide.

| Key | Action |
| --- | --- |
| ↑ / ↓ | previous / next task (done or not); the first press selects the first or last task |
| Ctrl/⌘ + ↑ / ↓ | previous / next unfinished task |
| Enter (no selection) | select the first task |
| PgUp / Home | first task (top) |
| PgDn / End | last task (bottom) |
| Ctrl/⌘ + Enter | toggle: with no selection, go to the first unfinished task (toast "Everything is done." if there is none); with a selection, clear it |
| Space / Enter | tick or untick the selected task (`app.toggleChecked`, an undo step). Space on a focused checkbox is left to the browser, so it doesn't toggle twice |
| Esc | reset everything except ticks: keyboard selection, search text, search dropdown, search box focus and the jump highlight. Handled by `SearchBox.resetAll()` (from inside the input or from the window) plus `nav.onKeydown` |
| E | edit the selected task: switches to Edit mode and focuses its text input (`nav.edit()` → `app.focusItem`) |
| / | focus search (`SearchBox`). Picking a result (Enter or click) scrolls to it, highlights it **and makes it the selection** (`nav.selectId`), so Space/Enter/E/arrows work on it right away. A heading result selects the first task after it |
| ← / → | previous / next sheet in the side-by-side pages layout (`PageLayout`) |

- `Viewer.svelte` attaches `nav.onKeydown` to the window. It clears the selection when another checklist opens or View mode is left.
- Moving the selection calls `keepInView(row)` (`core/ui/scroll.ts`), which knows about the sticky header. Do not use `scrollIntoView({ block: 'nearest' })` here: it treats a row hidden under the sticky header as visible, so moving up never scrolled. In the side-by-side layout the sheet is first centered in the strip if it is off-screen.

## Edit mode

- **Entering the list with no mouse:** `features/editor/keyboardEdit.ts` (`onEditKeydown`, attached to the window by `Editor.svelte`) runs when no text field has focus.
  - ↓, Enter, PgUp or Home focus the first line.
  - ↑, PgDn or End focus the last line.
  - Enter on a focused button is left alone.
- **Inside a line,** `ItemNode.svelte` handles the keys (see `editor.md`). PgUp and Ctrl+Home jump to the first line, and PgDn and Ctrl+End to the last (`app.focusEdge`). Esc leaves the line; pressing an arrow then re-enters the list.
- Ctrl/⌘ + Z / Shift + Z for undo and redo are handled in `App.svelte`.

## Help

`features/help/HelpDialog.svelte` lists every shortcut, with ⌘ on Mac and Ctrl elsewhere. It opens from the `?` button or the `?` key, which is handled in `App.svelte`. Key caps use the `.kbd` style in `theme.css`. **Keep the dialog in sync when shortcuts change.**
