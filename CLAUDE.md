# CLAUDE.md

## Read first

1. `README.md`: what the project is, stack, layout, commands.
2. `.knowledge/session_handoff.md`: current state and where the last session stopped.
3. `.knowledge/architecture.md` before any structural change. Read `.knowledge/features/*.md` before touching that feature.

## Project rules

- **No hosted backend, ever.** Static files only: no accounts, no analytics, no CDN fonts.
  All data stays in the browser (`localStorage`, URL hash, downloaded files). The only
  network calls allowed are ones the user starts: (a) AI chat requests from the browser
  straight to the AI provider with the user's own key (`features/ai-chat`), and (b) a
  WebSocket to a local `checkl-bridge` the user runs on their own machine (planned).
  Nothing is ever sent to a server we run, and API keys never go in URLs.
- **Styling is centralized.** Every color, font, radius and shadow is a token in
  `src/styles/theme.css` (Tailwind v4 `@theme`). Default Tailwind colors are switched off
  (`--color-*: initial`), so only theme colors exist. Shared primitives (`.btn`, `.card`,
  `.icon-btn`, `.field`, `.chip`, `.check`, `.dialog`, ...) also live there.
  Components use Tailwind utilities plus these classes. **Do not add `<style>` blocks or
  hex colors in components.** Add a token or primitive to `theme.css` instead.
- **Feature folders.** Each feature lives in `src/features/<name>/` and exposes its public
  API through `index.ts`. `src/core/` must not import from `src/features/`. Features may
  import from `core` and, through `index.ts`, from other features.
- **The PDF stays plain.** The neo-brutalism look is for the UI only. PDF and print output
  use black text and simple boxes.
- **JSON format v1 is a contract.** `core/model/validate.ts`, `core/model/serialize.ts`,
  the Gemini prompt (`features/ai-import/geminiPrompt.ts`) and the README format section
  must agree. If you change one, change all four and the tests.
- Structural doc changes go through `app.act(...)` in `core/state/store.svelte.ts`, so each
  one becomes its own undo step. Plain text edits bind directly to the `$state` doc.
- Do not use `alert`, `confirm` or `prompt`. Use toasts with Undo instead.
- Verify with `pnpm test`, `pnpm check` and `pnpm build`. UI changes also need a manual run in a browser (`pnpm dev`).
- For SEO work (meta tags, sitemap, Search Console), use the `search-engine-optimization` skill.

## Mandatory handoff

**After every edit you make to this project, update `.knowledge/session_handoff.md`
before ending your turn.** Do this without being asked; it is not optional. Write what
you changed, why, what is still in progress, and what the next agent should know. Keep it
current, not a log: overwrite stale "in progress" items once they are done, and don't just
append forever. There is one `session_handoff.md`. Overwrite it; don't create a new file
per session.

If your edit changes a feature's behavior, architecture or file layout, also update the
relevant file in `.knowledge/` in the same turn.
