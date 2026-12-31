# Plan: tool / MCP contract v2 (create, fill and style paper checklists)

_Status: planned, not started (2026-12-28). Belongs to `table-editor.md` (phase 5; use the table subset: tables, columns, rows, cells, text blocks, page breaks) and is the tool surface for `ai-chat-and-doc-settings.md` Phase 3 (the local `checkl-bridge` MCP server)._

## Goal

Any agent can build and style a checklist from outside the app, for example "make an inspection form with our logo, Yes/No/N/A columns, a red section band for Hazards, numbered a/b/c". The agents in scope:
- Gemini CLI, Claude Code and Claude Desktop, through MCP and `checkl-bridge`
- the in-app chat, with any provider

**One definition, three outputs.** `core/ai/tools.ts` stays the single source:

```
TOOL_DECLARATIONS (name, description, parameters JSON Schema, annotations)
   ├─ in-app chat  → Gemini functionDeclarations / OpenAI tools / Anthropic tools   (already built)
   ├─ checkl-bridge → MCP tools/list  { name, description, inputSchema, annotations }
   └─ docs          → generated table in this file + README (script: pnpm tools:docs)
runTool(doc, name, args) → { result, summary, changed }   ← the same executor for all of them
```

## Rules for every tool

- **Ids, not positions.** `get_document` returns ids for every block, column, row and asset. Agents pass them back. New objects get ids from the app; the tools return them.
- **Lenient input, strict effect.** Every write goes through the v2 validator.
  - Bad fields become `{ ok: false, error, hint }`. Nothing throws, and nothing half-applies.
  - Unknown keys are ignored and listed in `warnings`.
- **Undo:** one tool call is one undo step. A `batch` call is **one** step for all its operations, and it is atomic: if any operation fails, nothing changes.
- **Schema subset:** the parameter schemas use the subset every provider accepts.
  - Allowed: object/string/number/integer/boolean/array, `enum`, `required`, `items`.
  - Not allowed: top-level `anyOf`, or free-form objects.
  - Deep structures (a whole block, many rows) travel as typed arrays where the shape is small, or as a `*_json` string validated by the app. MCP clients get the same schemas.
- **MCP annotations:** read tools are `readOnlyHint: true`. `remove_*`, `replace_document` and `batch` are `destructiveHint: true`; the bridge asks the user before running these on large changes.
- **Colors and fonts** come only from the theme palette names: `lemon mint blush lilac azure coral ink none`. **No hex values**, so a form always stays within the app's design.
- **Images:**
  - Agents send image **bytes** (base64 plus mime). The app shrinks them and stores them as an asset.
  - **Tools never fetch URLs.** This matches the CLAUDE.md network rule.
  - Limits: 4 MB in, about 1600 px stored.

## Tool list

### Read (readOnly)

| Tool | Params | Returns |
| --- | --- | --- |
| `get_document` | `include_assets?: boolean` (default false: assets only as `{id, w, h, mime}`) | the full v2 doc with ids, row locations ("Page 2 · Section 3 · Row 4") and progress |
| `find` | `query`, `limit?` | fuzzy matches: `{block_id, row_id, column_id?, text, location}` |
| `list_templates` | none | `[{id, title, description, columns_preview}]` |
| `list_documents` | none | the library: `[{id, title, updated}]`, the bridge only |

### Documents

| Tool | Params | Notes |
| --- | --- | --- |
| `create_document` | `title`, `template_id?`, `open?: boolean = true` | a new library entry, optionally from a template; returns `document_id` |
| `open_document` | `document_id` | switches the open checklist (bridge) |
| `replace_document` | `document_json` (string, v1 or v2) | destructive; validated like Import |
| `set_info` | `title?`, `description?` | |
| `export_document` | `format: "json"` (later `"pdf"` → base64) | the JSON includes assets |

### Page and look

| Tool | Params |
| --- | --- |
| `set_page` | `size: A4\|LETTER`, `orientation: portrait\|landscape`, `margins: narrow\|normal\|wide` |
| `set_theme` | `theme: classic\|banded\|minimal\|grid`, `accent?: <palette name>` |
| `set_settings` | the display settings (checkbox side and shape, numbering, done style, font size, line height, row spacing, PDF ticks), as today |
| `set_header` / `set_footer` | `left?`, `center?`, `right?`: arrays of slot parts `{type: text\|image\|page_number\|date\|title\|field, text?, asset_id?, label?, height_mm?}`; `first_page_only?` |

### Blocks

| Tool | Params |
| --- | --- |
| `add_block` | `type` (title\|text\|fields\|checklist\|image\|signature\|split\|page_break), `after_block_id?` (default: end), `block_json?` (the block body as a JSON string) **or** the simple typed fields below |
| `edit_block` | `block_id`, `patch_json` (only the given fields change) |
| `move_block` | `block_id`, `after_block_id` (`""` = to the top) |
| `remove_block` | `block_id` |

Typed shortcuts for the common blocks, so most calls need no JSON strings:
- `add_text`: `text`, `style: plain\|banner`, `color?`
- `add_fields`: `fields: string[]`, `per_row: 1–4`
- `add_signature`: `labels: string[]` (default `["Name","Signature","Date"]`)
- `add_image`: `asset_id`, `width: 25\|50\|75\|100`, `align: left\|center\|right`

### Tables (checklist blocks)

| Tool | Params |
| --- | --- |
| `add_checklist` | `after_block_id?`, `columns: Column[]`, `numbering?: none\|1\|1.1\|1a`, `rows?: Row[]` |
| `add_column` | `block_id`, `column: Column`, `after_column_id?` |
| `edit_column` | `block_id`, `column_id`, `label?`, `kind?`, `options?: string[]`, `style?: boxes\|circles\|dropdown`, `width?: 5–80` (% of the table), `hidden_in_pdf?` |
| `remove_column` | `block_id`, `column_id` (the `main` column cannot be removed) |
| `add_rows` | `block_id`, `rows: Row[]`, `after_row_id?`, `parent_row_id?` |
| `edit_row` | `block_id`, `row_id`, `kind?: task\|section\|note`, `text?`, `note?`, `color?` |
| `move_row` | `block_id`, `row_id`, `direction: up\|down\|indent\|outdent` |
| `remove_row` | `block_id`, `row_id` |
| `set_cells` | `block_id`, `cells: [{row_id, column_id, value}]`, which **fills in** answers (ticks, choices, status, dates, text) |
| `style_rows` | `block_id`, `row_ids: string[]`, `color: <palette>` (section band or row tint) |

`Column = { label, kind: text|check|choice|status|priority|date|person|number, options?: string[], style?: boxes|circles|dropdown, width?: number, main?: boolean }`

`Row = { kind?: task|section|note, text, note?, color?, values?: [{column_label, value}], children?: Row[] }` (one nested level per call; deeper with `parent_row_id`)

Values by column kind:

| Kind | Value |
| --- | --- |
| `check` | `true`/`false` |
| `choice` | one of `options` |
| `status`, `priority` | an option label |
| `date` | `YYYY-MM-DD` |
| others | a string or number |

### Assets

| Tool | Params | Returns |
| --- | --- | --- |
| `add_asset` | `mime: image/png\|image/jpeg\|image/webp`, `base64`, `name?` | `asset_id, w, h` (after shrinking) |
| `remove_asset` | `asset_id` | fails if the asset is used, unless `force` |

### Batch

| Tool | Params |
| --- | --- |
| `batch` | `operations: [{tool, args_json}]`, max 50: **atomic, one undo step**. Lets an agent build a whole form in one call, while every operation is still checked by its own tool. |

## Example: building a styled inspection form over MCP

```jsonc
// tools/call
{ "name": "create_document", "arguments": { "title": "Construction site checklist", "template_id": "inspection" } }
// → { "ok": true, "document_id": "d_9k2", "blocks": [ … ids … ] }

{ "name": "add_asset", "arguments": { "mime": "image/png", "base64": "iVBORw0KGgo…", "name": "logo" } }
// → { "ok": true, "asset_id": "a_logo1", "w": 600, "h": 180 }

{ "name": "batch", "arguments": { "operations": [
  { "tool": "set_header", "args_json": "{\"right\":[{\"type\":\"image\",\"asset_id\":\"a_logo1\",\"height_mm\":14}]}" },
  { "tool": "set_theme",  "args_json": "{\"theme\":\"classic\",\"accent\":\"coral\"}" },
  { "tool": "add_rows",   "args_json": "{\"block_id\":\"b_tbl\",\"rows\":[{\"kind\":\"section\",\"text\":\"Hazards\",\"color\":\"coral\"},{\"text\":\"Is the muster point nominated?\"}]}" },
  { "tool": "set_settings", "args_json": "{\"numbering\":\"steps\",\"checkSide\":\"right\"}" }
] } }
// → { "ok": true, "applied": 4, "summary": ["Header updated", "Theme classic / coral", "Added 2 rows", "Changed settings"] }

{ "name": "set_cells", "arguments": { "block_id": "b_tbl", "cells": [
  { "row_id": "r_14", "column_id": "res", "value": "No" },
  { "row_id": "r_14", "column_id": "act", "value": "Name a muster point before Monday" } ] } }
```

## MCP extras for the bridge (phase 3 of the AI plan)

- **Resources:**
  - `checkl://document/current`: the v2 JSON, without asset bytes.
  - `checkl://templates`: the template list.
  - `checkl://document/current/pdf`: later.
  - Resources are read-only and mirror `get_document`.
- **Prompts** (MCP `prompts/list`): `make-checklist(topic, template?)` and `restyle(theme)`. These are optional helpers for clients that show prompts.
- **Notifications:** when the user edits in the browser, the bridge sends `notifications/resources/updated` for `checkl://document/current`, so agents know to re-read.
- **Auth and pairing** stay as already planned: a localhost-only token in the pairing link, with confirmation for destructive tools.

## Build steps (inside paper-editor phase 6)

1. Move today's v1 tools onto the v2 model. The tool names in `core/ai/tools.ts` stay where they still fit (`find_items` → `find`, with aliases kept for one release).
2. Add the new tools in groups: tables, then page and look, then assets, then batch. Each has unit tests in `tools.test.ts`, including atomic rollback for `batch`.
3. `toMcpTools()` maps `TOOL_DECLARATIONS` to MCP `{name, description, inputSchema, annotations}`. It gets a snapshot test so the MCP schema can't drift.
4. Update the system prompts (chat and Gemini copy-prompt) to v2, along with the tool docs table generated by `pnpm tools:docs`.
5. The bridge package (AI plan Phase 3) imports the same executor. The browser tab runs the calls, so undo, validation and live updates are identical.
