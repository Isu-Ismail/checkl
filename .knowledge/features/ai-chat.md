# AI chat (in-app, the user's own key, many providers)

Plan: `.knowledge/plans/ai-chat-and-doc-settings.md` (Phase 2, done). The allowed network calls are set by the CLAUDE.md rule: **browser → AI provider only, with the user's own key**.

## Files

| File | What |
| --- | --- |
| `src/core/ai/tools.ts` | **Tool contract** (pure, tested in `tools.test.ts`). The planned local bridge will reuse it. |
| `src/features/ai-chat/providers/types.ts` | Adapter contract (`ProviderAdapter.createSession/listModels`, `ChatSession.send(parts, {onText, onTool}, signal)`), `ProviderError`, shared `parseSse` and `httpHint`. |
| `src/features/ai-chat/providers/index.ts` | **Provider registry** behind the dropdown (`PROVIDERS`, `ADAPTERS`, `providerInfo`). |
| `src/features/ai-chat/providers/gemini.ts` | Gemini REST client (`runTurn`, `listModels`) plus `geminiAdapter`. |
| `src/features/ai-chat/providers/openai.ts` | OpenAI-compatible Chat Completions adapter, used by OpenAI, OpenRouter, Groq, Ollama and Custom. |
| `src/features/ai-chat/providers/anthropic.ts` | Claude adapter built on the official `@anthropic-ai/sdk`, **lazy-loaded** (its own ~490 KB chunk). |
| `providers/*.test.ts` | Mocked-fetch tests for every adapter. |
| `src/features/ai-chat/systemPrompt.ts` | Assistant instructions: what checklists are, location labels, which tool to use when, reply style. |
| `src/features/ai-chat/chat.svelte.ts` | Conversation state, key and model storage, a turn → one undo step, per-answer Undo. |
| `src/features/ai-chat/ChatPanel.svelte` | The panel: key setup, messages, suggestions, input, stop, Undo. |

## Tools (`TOOL_DECLARATIONS` + `runTool(doc, name, args)`)

- **Read:** `get_checklist` (an outline with item `id`s and "Page · Part · Step" `location` labels) and `find_items` (fuzzy search).
- **Whole checklist:** `replace_checklist(checklist_json)`. The JSON string goes through `validateDoc`, so it is as lenient as Import.
- **Items:** `add_items(page | after_id | parent_id, items[] with one level of children)`, `edit_item`, `move_item(up|down|indent|outdent)` and `remove_item`.
- **Pages:** `add_page`, `edit_page(rename | remove)` and `split_page`.
- **Info and look:** `set_info` (title, description) and `set_settings` (checklist display settings, through `parseSettings`).

Rules for all tools:
- Parameters use only the JSON-Schema subset Gemini accepts. There are no free-form objects; whole checklists travel as a JSON **string**.
- `runTool` mutates the doc in place. It returns `{ result (for the model), summary (for the chat), changed }`. It never throws for bad arguments; it returns `{ ok: false, error }` instead.
- Pages are 1-based. Item ids are the doc's own ids.

## Providers (dropdown in the chat setup)

| id | Adapter | Base URL | Key | Default model |
| --- | --- | --- | --- | --- |
| `gemini` | gemini | (fixed) | required | `gemini-3.5-flash-lite` |
| `anthropic` | anthropic | (SDK) | required | `claude-opus-5-5` |
| `openai` | openai | `https://api.openai.com/v1` | required | none: the user picks from the loaded list |
| `openrouter` | openai | `https://openrouter.ai/api/v1` | required | user picks |
| `groq` | openai | `https://api.groq.com/openai/v1` | required | user picks |
| `ollama` | openai | `http://localhost:11434/v1` (editable) | optional | user picks; Ollama must allow this site via `OLLAMA_ORIGINS` |
| `custom` | openai | user enters | optional | user enters |

- We don't hard-code model names we can't check. "Load models" fills the picker from the provider's models endpoint with the user's key.
- The model must support tool calling.
- Adding a provider that speaks the OpenAI format means **one new entry in `PROVIDERS`**.

### OpenAI-compatible facts

- `POST {base}/chat/completions` with `stream: true`. The stream is SSE and ends with `data: [DONE]`.
- Text arrives in `choices[0].delta.content`.
- Tool calls arrive as fragments in `delta.tool_calls[]`, keyed by `index`. The `arguments` JSON string is split across chunks and joined before parsing.
- Tool results go back as `{role:'tool', tool_call_id, content}`.
- Auth: `Authorization: Bearer`, left out when there is no key.

### Anthropic facts (per the claude-api skill)

- Official SDK with `dangerouslyAllowBrowser: true`, which sends the browser-access header. It uses `client.beta.messages.stream` and `finalMessage()`.
- Tools run only when `stop_reason === 'tool_use'`. All `tool_result` blocks go back in **one** user message, and the assistant `content` is sent back unchanged.
- Tools set `eager_input_streaming: true`. Their inputs are still checked by `runTool`.
- No `temperature`.
- Refusal fallback: `fallbacks: 'default'` with beta `server-side-fallback-2026-07-01`, **only** for `claude-fable-5-2`, `claude-fable-5-1`, `claude-opus-5-5`, `claude-opus-5` and `claude-sonnet-5-5`.
- Errors are mapped from the SDK's typed classes.

## Gemini client facts (checked against the docs, 2026-12-24)

- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse`. Each SSE `data:` line is a whole GenerateContentResponse.
- **The key goes in the `x-goog-api-key` header, never in the URL.**
- Body: `systemInstruction {parts}`, `contents`, `tools: [{functionDeclarations}]`, `toolConfig.functionCallingConfig.mode = AUTO`.
- Calls: `parts[].functionCall {name, args, id?}`. Replies: a `user` content holding `parts[].functionResponse {name, response, id?}`.
- **The model's parts are sent back exactly as received.** This keeps fields such as thought signatures that newer models need.
- The model list changes often. The default is `gemini-3.5-flash-lite` (`DEFAULT_MODEL`), and the setup form fills a picker from `GET /v1beta/models` with the user's key. Check the docs before changing the default.

## Turn flow (`chat.send`)

1. Start a new conversation when the open checklist changes (`app.currentId`).
2. If the doc changed since the model last saw it, the user message carries the current `outline()` JSON, so the model does not have to spend a round on `get_checklist`.
3. `app.checkpoint()` runs, then the tools run against `app.doc` live, then `app.checkpoint()` runs again. The whole answer is **one undo step**.
4. The message keeps the pre-turn JSON, and its **Undo these changes** button restores it (`app.replaceDoc`). The model is told about the undo on the next turn.
5. Errors (bad key, 404 model, 429 quota, blocked) become readable text in the message. Stop (button, or Esc while busy) aborts the fetch.

## Storage and privacy

- `checkl:v1:ai`: `{provider, remember, models: {id: model}, baseUrls: {id: url}}`.
- `checkl:v1:ai-key:<provider>`: one key per provider. It is in localStorage when "Remember" is on, otherwise in sessionStorage. "Forget key" clears it.
- The old Gemini-only `checkl:v1:ai-key` is moved to `checkl:v1:ai-key:gemini` on load.
- A model session is rebuilt whenever the provider, model, URL or key changes. After an error the next message also starts a fresh session, because the history for that turn may be incomplete.
- The checklist is sent to the chosen provider **only when the user sends a message**. The panel names the provider.
- The old copy-the-prompt flow (`PromptDialog`) is still available. It opens from the top bar in Edit mode and from "No key?" in the chat setup.

## UI placement

- `App.svelte` opens the chat from the **AI chat** button (sm+), or from the `⋯` menu on phones, in View and Edit mode.
- It is the right-hand panel: a sticky column at 1280 px and wider, a drawer with a backdrop below that.
- Only one right-hand panel shows at a time. The chat wins: opening the JSON panel closes the chat, and opening the chat hides the JSON panel.
