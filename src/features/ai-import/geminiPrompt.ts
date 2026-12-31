/**
 * Prompt the user copies into Gemini (or any chat LLM). It describes the JSON
 * format exactly as `validate.ts` reads it, so the reply can be pasted straight
 * into the Import dialog.
 */

export const GEMINI_URL = 'https://gemini.google.com/app';

const EXAMPLE = {
  version: 1,
  title: 'Weekend camping trip',
  description: 'Two nights, car camping, 2 people.',
  pages: [
    {
      title: 'Before you leave',
      items: [
        { text: 'Shelter', type: 'heading' },
        {
          text: 'Tent',
          children: [{ text: 'Check poles and pegs' }, { text: 'Pack rain fly', note: 'Forecast says light rain' }],
        },
        { text: 'Sleeping bags' },
        { text: 'Food', type: 'heading' },
        { text: 'Plan meals for 2 days', note: 'Breakfast, lunch, dinner' },
      ],
    },
    {
      title: 'At the campsite',
      items: [{ text: 'Pick a flat spot away from water' }, { text: 'Pitch the tent' }],
    },
  ],
};

export function buildPrompt(topic: string, extra = ''): string {
  const subject = topic.trim() || '<describe the checklist you need>';
  const details = extra.trim();

  return `Create a checklist and return it as JSON for a checklist app.

Return ONLY the JSON object. No markdown code fences, no explanation before or after it.

FORMAT
{
  "version": 1,
  "title": string,
  "description": string (optional, one or two sentences),
  "settings": Settings (optional, see below),
  "pages": [
    {
      "title": string (optional),
      "items": [Item, ...]
    }
  ]
}

Item = {
  "text": string,
  "type": "task" or "heading" (optional, default "task"),
  "note": string (optional),
  "children": [Item, ...] (optional)
}

Settings = how the checklist looks (all keys optional):
{
  "checkSide": "left" or "right",
  "checkShape": "square" or "round",
  "numbering": "none", "numbers" or "steps",
  "doneStyle": "strike", "dim" or "hide",
  "exportTicks": "show" or "blank",
  "fontSize": number 12-24,
  "lineHeight": number 1.1-2.2,
  "rowSpacing": number 0-18
}

RULES
- Every entry in "pages" is printed on its own PDF page. Start a new page where a new phase, day, room or stage begins. Use 1 page for short lists.
- A "task" gets a checkbox. A "heading" has no checkbox and only groups the tasks below it on the same page.
- Put sub-steps in "children". Nest at most 4 levels deep.
- Keep "text" short (under 90 characters). Put extra detail in "note".
- Do not include "checked", "id" or any other fields.
- Use plain text only: no emoji, no markdown.
- Only include "settings" when the request asks for a look (for example "numbered steps" or "checkboxes on the right").

EXAMPLE
${JSON.stringify(EXAMPLE, null, 2)}

CHECKLIST TO CREATE
${subject}${details ? `\n\nEXTRA REQUIREMENTS\n${details}` : ''}`;
}
