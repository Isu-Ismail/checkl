/**
 * Pull a JSON object out of text pasted from an LLM reply.
 *
 * Handles:
 * - ```json ... ``` (or plain ```) code fences, with prose before or after
 * - prose around a raw object ("Here is your checklist: { ... } Hope this helps")
 * - a leading BOM
 * - trailing commas before } or ] (a common LLM slip)
 */
export function extractJson(input: string): string {
  let text = input.replace(/^﻿/, '').trim();

  const fence = /```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(text)) !== null) {
    if (match[1].includes('{')) {
      text = match[1].trim();
      break;
    }
  }

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end > start) {
    text = text.slice(start, end + 1);
  }

  return removeTrailingCommas(text);
}

/** Remove commas that directly precede } or ], ignoring anything inside strings. */
export function removeTrailingCommas(json: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < json.length; i++) {
    const ch = json[i];

    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === ',') {
      let j = i + 1;
      while (j < json.length && /\s/.test(json[j])) j++;
      if (json[j] === '}' || json[j] === ']') continue;
    }

    out += ch;
  }

  return out;
}
