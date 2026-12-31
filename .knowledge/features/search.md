# Search (View mode)

The search box sits inside the compact title card at the top of View mode, next to the export buttons.

Files: `src/core/model/search.ts` (pure logic, tested in `search.test.ts`), `src/features/viewer/SearchBox.svelte`, `src/features/viewer/jump.svelte.ts`.

## Index and cache

- `buildIndex(doc)` flattens the doc into `SearchEntry`s, each with its id, text, note, words and a location.
- `getIndex(doc)` caches the last index, keyed by `JSON.stringify(doc)`. `SearchBox` reads it through `$derived(getIndex(app.doc))`, so the index is rebuilt only when the doc changes. Typing a query only scores the cached entries.
- The cache lives in memory, not in localStorage. Rebuilding it is cheap, and every doc change would make a stored copy stale anyway.

## Location labels ("Page 1 · Part 2 · Step 3.1")

- **Page**: the 1-based page number.
- **Part**: the 1-based count of **top-level** headings on that page. Items before the first heading have no part ("Page 1 · Step 1").
- **Step**: numbering of tasks inside the part, restarting at each top-level heading. Nested tasks get dotted numbers (`3.1`).
- Headings do not count as steps. Tasks nested under a top-level heading are that part's first steps, and top-level tasks after the heading continue the count.
- Empty rows are skipped.

## Matching

- Each query word must match some word in the item's text or note. Scores per word:
  - exact word: 10
  - word prefix: 8
  - substring: 6
  - fuzzy: up to 4
- Fuzzy matching uses Damerau-Levenshtein distance. Words of 1-2 letters must match exactly. Words of 3-5 letters allow 1 edit, longer words allow 2.
- Each word is compared both with whole words and with the start of longer words. So "kil" and "gil" find "oil" (whole word) and "fill" ("fil" at the start).
- Headings get a +0.5 boost. Results with any fuzzy word show a "similar" chip. Literal query words are highlighted with `<mark>`.
- Accents are folded (NFKD) before matching.

## Jump

`jump.to(id)` finds `[data-view-item="<id>"]` (set on `ViewItem`'s `<li>`) and scrolls to it with `scrollToElement` (`core/ui/scroll.ts`):
- In the horizontal layout, the sheet strip first scrolls so the sheet is centered.
- The page then scrolls natively (`window.scrollTo`, smooth), so the item sits in the upper third below the sticky header.

The item gets a lemon highlight for 2.2 s and becomes the keyboard selection (`nav.selectId`). So Space or Enter ticks it, E opens it in Edit mode, and the arrows continue from it.

Keys: `/` focuses the box (unless focus is in an input), Up/Down pick a result, Enter jumps, Esc clears the query, closes the list, leaves the box and clears the keyboard selection and highlight (`resetAll`). Esc pressed elsewhere on the page does the same.
