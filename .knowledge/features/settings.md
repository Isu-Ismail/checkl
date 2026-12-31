# Settings (display options)

## Where settings live (format v1 `settings`)

- A checklist can carry its own settings, `doc.settings: Partial<Settings>`, saved in its JSON as `"settings": {...}`. They travel with export and share links.
- The browser defaults (`ui.settings`, in `checkl:v1:ui`) fill every key the checklist leaves out.
- `core/state/settings.svelte.ts`:
  - `effectiveSettings()` returns `{ ...ui.settings, ...app.doc.settings }`. **Every reader uses this, never `ui.settings` directly**: App, ItemNode, ViewItem, Editor, Viewer, PrintView, PdfDialog and SettingsDialog.
  - `setDocSetting(key, value)` writes to the open checklist. It is a plain mutation, so the undo history groups a slider drag into one step.
  - `isDocSetting(key)` drives the "own" chip.
  - `useDocSettingsAsDefault()` copies the current settings to `ui.settings`.
  - `clearDocSettings()` empties `doc.settings` as one undo step.
- The types, `DEFAULT_SETTINGS`, `CHOICES`, `RANGES` and the lenient `parseSettings()` live in `core/model/settings.ts`, which has no imports. `ui.svelte.ts` re-exports them. `validateDoc` turns every bad key into a warning such as `settings.fontSize: must be a number from 12 to 24, ignored`.


Files:
- `src/features/settings/SettingsDialog.svelte`: a wide dialog that edits the **open checklist's** settings. A note says so, and an "own" chip marks keys the checklist sets itself. Footer buttons: "Use as my default" and "Reset to my defaults". It is (`Dialog wide`) opened from the gear icon in the top bar. Controls are on the left, a **live preview** on the right: "Screen" (`PreviewList` from the viewer, the real View-mode rows) and "PDF / print" (`PaperDoc` from export, the same renderer print uses). A toggle shows Both, Screen or Paper.
- `src/core/state/ui.svelte.ts`: `ui.settings`, `DEFAULT_SETTINGS`, `CHOICES` (option lists), `RANGES` (slider min/max/step), `ui.set()` and `ui.resetSettings()`. Settings are saved in `checkl:v1:ui`. On load, values outside `CHOICES` or `RANGES` are dropped, and old saves with `textSize`/`density` presets are converted to numbers.

## Options

| Key | Values | Screen | PDF and print |
| --- | --- | --- | --- |
| `checkSide` | left / right | both modes | yes |
| `checkShape` | square / round | both modes | yes |
| `numbering` | none / numbers (`2.`) / steps (`1.2`) | both modes | yes, in its own column so notes line up under the text |
| `doneStyle` | strike / dim / hide | View mode (the editor never hides rows) | yes, when `exportTicks` is `show` |
| `exportTicks` | show / blank | (none) | blank = empty boxes and every row kept |
| `fontSize` | 12–24 px (default 16) | item text | × 10.5/16 → pt (16px = 10.5pt) |
| `lineHeight` | 1.10–2.20 (default 1.45) | item text | the same value |
| `rowSpacing` | 0–18 px (default 6) | padding above and below each row | × 10.5/16 × 0.8 → pt |

## How they are applied on screen

- `core/ui/settingsStyle.ts` → `settingsAttrs(settings)` returns `data-check-side`, `data-check-shape` and a style string with `--item-font`, `--item-leading` and `--item-pad`. It is spread on `<main>` in `App.svelte` (with `effectiveSettings()`) and on the preview container.
- The "Display settings" block in `theme.css` reads these values. It is **unlayered on purpose**. The first version sat in `@layer components` and lost to Tailwind utilities on the same elements (`py-2`, `ml-11`), so Compact/Comfortable did nothing in the viewer.
  - `.item-body` sets the font size and line height.
  - `label.item-row` and `.view-heading` (View) use `--item-pad`. `.edit-row` (Edit) uses half of it.
  - Side and shape use `order` on `.item-check`/`.item-actions` and `border-radius` on `.check-box`.
- Item text sizes inside rows are in `em`, so they scale with `.item-body`. Do not put fixed `py-*`, `leading-*` or `text-[rem]` on item rows; use the variables.
- Done style: `.done-strike` / `.done-dim`. `hide` is handled in `ViewItem` with `isSubtreeDone`.

## PDF and print

- Sizes come from `features/export/exportStyle.ts` → `exportMetrics(settings)`: font pt, line height, row gap pt and box pt. `pdf.ts` and `PaperDoc.svelte` both use it, so PDF, print and the paper preview match.
- PDF: `PdfDialog` passes `style: effectiveSettings()`. Its Boxes toggle writes `exportTicks` to the checklist. `buildDocDefinition` sets `defaultStyle.lineHeight`. The step number is a fixed-width column sized to the longest step label.
- Print: `PrintView.svelte` = `<PaperDoc doc={app.doc} settings={effectiveSettings()} />`, shown only in print.

## Step numbers

`core/model/numbering.ts`: `stepMap(doc)` builds id → step from the search index, and `formatStep()` turns a step into the label. Editor, Viewer and PreviewList provide the map through `core/ui/stepContext.ts`.
