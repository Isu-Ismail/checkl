# Share links and AI import

## Share links (`src/features/share/`)

- Format: `#c=<base64url(deflate-raw(JSON.stringify(toExportJson(doc))))>`. It uses the native
  `CompressionStream`, with no dependency. The hash never reaches the server.
- `ShareDialog` rebuilds the link whenever the doc or the "Include my ticks" option changes. That option is off by default, so a shared link is a blank template.
  The dialog warns above `LONG_URL_WARNING` (8000 characters).
- `hashRoute.ts`, started in `main.ts`, reads the hash on load and on `hashchange`, then calls
  `app.openShared(doc)`. This puts the store in `mode: 'shared'`, where nothing is autosaved.
- `ShareBanner` offers two actions:
  - **Save**: `app.saveShared()` creates a library entry and clears the hash.
  - **Close**: `app.discardShared()` returns to the last local checklist.
- The hash handling lives in the share feature on purpose, so `core` stays free of feature imports.
- Changing the JSON format changes old links too: links contain export JSON, which is validated on decode.

## AI import (`src/features/ai-import/`)

- `geminiPrompt.ts` → `buildPrompt(topic, extra)` contains the format spec, the rules (JSON only,
  one `pages` entry per printed page, max 4 levels in the prompt (the app allows 6), short `text`
  with details in `note`, no `checked`/`id`, no emoji) and one example. Keep it in sync with
  `validate.ts`.
- "Open Gemini" is a plain link to `https://gemini.google.com/app`. The app sends no data to it.
- `ImportDialog` takes pasted text or a `.json` file (read locally with `file.text()`).
  `parseChecklistText` = `extractJson` (code fences, surrounding prose, trailing commas)
  then `JSON.parse` then `validateDoc`. Errors block the import. Warnings show under "fixed automatically".
  The import always creates a **new** library entry.

## JSON panel (`src/features/json-panel/`)

- It shows `stringifyDoc(app.doc)`. While the textarea has focus, store changes do not overwrite what the user is typing.
- Typing is parsed after a 300 ms pause. Valid JSON that differs from the current doc goes to `app.replaceDoc` (one undo step, new ids).
  Invalid JSON shows the errors and leaves the doc as it is.
- If the text equals the canonical JSON, nothing is applied. Without this check, focusing and then leaving the panel would drop the editor's empty rows, because `validateDoc` drops empty items.
