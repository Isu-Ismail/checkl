# Plan: checklist settings in JSON, in-app AI chat, local agent bridge

_Status: **Phases 1 and 2 done** (2026-12-24). Phase 3 not started. Decisions taken by the user:_
- AI: **in-app chat with the user's own Gemini API key now**; the **local bridge** (MCP + WebSocket + ACP) is a later phase.
- Checklist `settings`: **the checklist overrides**. Opening a checklist applies its settings, the browser settings fill in any gaps, and edits made while it is open are saved to that checklist.

## Why

Today, making a checklist with AI means leaving the app: copy the prompt, paste it into Gemini, copy the reply, then import it.
The goal is a "Gemini in Google Forms" experience: chat inside the app and watch the checklist change.
A second goal is for external agents (Gemini CLI, Claude Code, ...) to edit the open checklist through MCP tools.
Checklists should also carry their own look (checkbox side, numbering, font size ...), so shared and exported lists look the same everywhere.

## Constraint change — DONE (CLAUDE.md updated)

CLAUDE.md says "No backend, ever ... no API calls". Reword it to:

> No hosted backend, no accounts, no analytics. All data stays in the browser. The only network
> calls allowed are ones the user starts: (a) AI chat requests from the browser straight to the AI
> provider with the user's own key, (b) a WebSocket to a local `checkl-bridge` the user runs on
> their own machine. Nothing is ever sent to a server we run.

---

## Phase 1: `settings` in the JSON format (small) — DONE

**Format (still `version: 1`; the field is optional and additive):**
```json
{ "version": 1, "title": "…", "settings": { "checkSide": "right", "numbering": "steps", "fontSize": 15 }, "pages": [ … ] }
```
The allowed keys are the existing display settings: `checkSide`, `checkShape`, `numbering`, `doneStyle`, `exportTicks`, `fontSize`, `lineHeight`, `rowSpacing`.

1. **Move the settings types into the model.**
   - Move `Settings`, `DEFAULT_SETTINGS`, `CHOICES` and `RANGES` from `core/state/ui.svelte.ts` to a new pure file `core/model/settings.ts`, so the validator can use them.
   - `ui.svelte.ts` then imports them from there.
2. **Types** (`core/model/types.ts`): add `settings: Partial<Settings>` to `ChecklistDoc` (default `{}`) and `settings?: Partial<Settings>` to `ChecklistJson`.
3. **Validate** (`validate.ts`): parse `settings` leniently. Known keys must hold valid values or be in range. Unknown or invalid keys become **warnings**, never errors. `reviveDoc` keeps settings.
4. **Serialize** (`serialize.ts`): write `settings` only when it is not empty. Share links get it automatically, because they use export JSON.
5. **Effective settings.**
   - Built as the function `effectiveSettings()` (reactive, reads `$state`) in `core/state/settings.svelte.ts`, instead of an exported `$derived`.
   - Every reader of `ui.settings` switches to it: App `settingsAttrs`, ItemNode, ViewItem, PaperDoc/PrintView, PdfDialog and the numbering providers.
6. **Settings dialog.**
   - Controls write to `app.doc.settings` through `app.act`, so each change is one undo step and is saved with the checklist.
   - A scope line reads: "These settings are saved with *this checklist*."
   - New buttons: **"Use as my default"** copies them to `ui.settings`; **"Reset to my defaults"** clears `doc.settings`.
   - The preview keeps using `effectiveSettings`.
7. **Gemini prompt** (`geminiPrompt.ts`): document the optional `settings` block with its allowed values and ranges, and say "only include it if the user asks for a look".
8. **Docs and tests.**
   - Update the README format section, `settings.md` and `architecture.md`.
   - New tests: validation (good, bad and out-of-range values become warnings), round-trip export/import, a share link carrying settings, and override precedence.

Keep the four files of the CLAUDE.md "JSON format v1 is a contract" rule in sync: validate, serialize, prompt, README.

---

## Phase 2: in-app AI chat with the user's own Gemini key — DONE (see `.knowledge/features/ai-chat.md`)

**User flow:**
- An **AI chat** panel opens from the top bar (✨). It sits on the right like the JSON panel, as a drawer under 1280 px, and is also available in View mode.
- The first time, the panel asks for a Gemini API key. It links to Google AI Studio, says plainly that the key stays in this browser, and has a "remember key" toggle (localStorage, or sessionStorage if off).
- The user types, e.g. "make a 3-page moving checklist" or "add a step about the cat after step 1.2 on page 2". The reply streams in, and the checklist changes live. Every AI turn is one undo step and gets an **Undo** button in the chat.
- The old copy-the-prompt flow stays as the no-key fallback.

**Architecture:**
- **`core/ai/tools.ts`** (pure, unit-tested): the single tool contract, reused by Phase 3. It holds JSON-Schema tool definitions and an executor `runTool(doc, name, args) → { summary, changed }`. Tools:
  - Read:
    - `get_checklist`: export JSON plus each item's short id and its "Page · Part · Step" label from the search index.
    - `find_items(query)`: uses `core/model/search.ts`, so fuzzy matching works.
  - Write:
    - `replace_checklist(json)`, validated by `validateDoc`. It goes through the same lenient parsing as import.
    - Items: `add_items(page, after?, items[])`, `edit_item(id, {text?, note?, checked?, type?})`, `move_item(id, before|after|parent)` and `remove_item(id)`.
    - Pages and settings: `add_page`, `split_page`, `set_settings(partial)`.
  - Write tools call the existing `core/model/tree.ts` operations. The ids are the existing item ids.
- **`features/ai-chat/`**:
  - `ChatPanel.svelte`: message list, input and key setup.
  - `chat.svelte.ts`: conversation state, in memory with an optional per-checklist history.
  - `providers/gemini.ts`: Gemini `streamGenerateContent` (SSE) with function calling, through an adapter interface `ChatProvider { stream(messages, tools, signal) }`. Other providers can plug in later: any OpenAI-compatible endpoint (for example a local Ollama), or Anthropic with its browser-access header.
- **Applying tool calls:** wrap the whole AI turn in one `app.act` (so one undo step). The model, endpoint and key are stored in `checkl:v1:ai`.
- **Model:** a configurable model id, defaulting to a current Gemini Flash model. **Check the exact model name and the API shape against Google's docs when implementing; do not hard-code from memory.**
- **Privacy:** the current checklist is sent to Google only when the user sends a message. The chat header says so. The key is never put in a URL. All calls go straight from the browser to `generativelanguage.googleapis.com`.

**Verify:**
- Unit tests for every tool (good and bad arguments).
- A mocked provider stream test.
- Manual run with a real key:
  - Create from scratch.
  - Edit a step by its "Page · Part · Step" label.
  - Undo an AI turn.
  - Make sure a bad key shows a clear error.
  - Check the mobile drawer.

---

## Phase 3 (later): local agent bridge, MCP + WebSocket + ACP

> The v2 tool and MCP surface it exposes (create, fill and style paper checklists, assets, batch, resources) is specified in `mcp-tools-v2.md`.

A browser tab cannot be a server, and it cannot start processes. So a small optional helper runs on the user's machine:

- **`bridge/`** (a separate package, `npx checkl-bridge`, Node, using `@modelcontextprotocol/sdk` and `ws`):
  1. Starts a WebSocket on `127.0.0.1:<port>` and prints a **pairing link** with a random one-time token: `https://<app>/#bridge=<port>.<token>`. The token is in the hash only, so it is never sent to the static host.
  2. Is an **MCP server** (stdio), so Gemini CLI, Claude Code and Claude Desktop can add it. It exposes the **same tools as `core/ai/tools.ts`**: the schemas are generated from that file so the two never drift. Each call is relayed to the paired tab, which runs it through the same executor (one undo step per call) and returns the result.
  3. Optionally hosts an **ACP agent**, for example Gemini CLI in ACP mode (check the current flag). The in-app ChatPanel can then use "Local agent" as a provider: chat in the app, while the agent runs on the user's machine with its own login and MCP tools.
- **Browser side:** `features/agent-bridge/` reads `#bridge=`, connects, shows a "Connected to local agent" chip and an activity log, and lets the user disconnect.
- **Security:**
  - Bind to localhost only and check the token on connect and on every message.
  - Check the browser origin.
  - Ask the user before large or destructive changes (`replace_checklist`, `remove_item` on many items).
  - Expect Chrome's local-network permission prompt when a public site connects to localhost, and document it.
- Publishing the npm package is an outward step: the user decides when.

---

## Order and size

| Phase | Size | Depends on |
| --- | --- | --- |
| 1. Settings in JSON | small (1 session) | none |
| 2. In-app chat with own key | medium (2–3 sessions) | Phase 1 (for `set_settings`), plus the CLAUDE.md rule change |
| 3. Local bridge + ACP | medium-large | Phase 2's `core/ai/tools.ts` |
