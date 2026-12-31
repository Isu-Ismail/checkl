# Export: PDF and print

Files: `src/features/export/` (`pdf.ts`, `exportStyle.ts`, `PdfDialog.svelte`, `PaperDoc.svelte`, `PrintView.svelte`, `print.ts`).

## PDF (pdfmake 0.3)

- The user asked for a **plain** PDF: black text, a thin 9pt square per task, headings bold
  with no box, notes in small gray text, and a footer reading `n / total`. Do not bring the UI's neo-brutalism styling into it.
- Each `doc.pages[i]` with `i > 0` is a `{stack, pageBreak: 'before'}`. A long page overflows
  onto more sheets on its own. Each task row has `unbreakable: true`.
- Checkbox: a pdfmake `canvas` rect, or an ellipse when the shape setting is round. The tick is a polyline, drawn only when `exportTicks` is `show` (the default). `blank` gives empty boxes for pen use.
- Every display setting applies to the PDF and to print, including font size, line height and row spacing, all converted from the screen values by `exportMetrics`. See `.knowledge/features/settings.md`.
- **Font**: we use the standard Helvetica font container (`pdfmake/build/standard-fonts/Helvetica.js`,
  24 KB). The bundled Roboto vfs (850 KB) is not used. It must be registered with
  `pdfMake.addFontContainer(...)` and selected with `defaultStyle.font = 'Helvetica'`.
  Otherwise pdfmake looks for Roboto and fails.
- Helvetica is Windows-1252 only. pdfkit writes **garbage** for other code points rather
  than throwing, so every string goes through `pdfSafeText`. It keeps Latin-1 and the
  cp1252 extras, maps a few symbols (`✓`→`v`, `→`→`->`), drops emoji, strips accents
  where possible, and turns anything else into `?`. `hasUnsupportedText` drives the warning in the dialog.
- Module loading: `import('pdfmake/build/pdfmake')` plus the Helvetica file, with CJS
  interop through `.default ?? module`. Types come from `@types/pdfmake`. The Helvetica module
  is declared in `src/types/pdfmake-fonts.d.ts`.

## Print fallback

`PrintView.svelte` renders `PaperDoc.svelte` (the same plain layout and settings as the PDF, with
`break-before-page` per page). `printDoc(title)` sets `document.title` (the default PDF
file name) for the print dialog, then restores it on `afterprint`. Use it for scripts
Helvetica cannot draw (Hindi, Arabic, CJK) and for emoji.

## JSON export

This is not in this folder. It is one line in `features/editor/DocHeader.svelte` (`stringifyDoc` plus `downloadText`).


## Table checklists

Tables have their own PDF and print path (`tablePdf.ts`, `TablePaper.svelte`, both from `tableExport.ts`). See `features/table-editor.md` → PDF and print.
