import { validateDoc } from '../model/validate';
import { createDoc, type ChecklistDoc } from '../model/types';

/** First-run checklist. It doubles as a short tour of the features. */
const WELCOME = {
  version: 1,
  title: 'Welcome to checkl',
  description: 'A small checklist maker that lives in your browser. Everything here is editable.',
  pages: [
    {
      title: 'Getting started',
      items: [
        { text: 'Editing', type: 'heading' },
        { text: 'Click any line and type', checked: true },
        { text: 'Press Enter to add a line below', note: 'Backspace on an empty line deletes it' },
        {
          text: 'Tab indents a line, Shift+Tab outdents it',
          children: [{ text: 'Like this nested step' }, { text: 'And this one' }],
        },
        { text: 'Alt+Up and Alt+Down move a line' },
        { text: 'Pages', type: 'heading' },
        { text: 'Each page prints on its own PDF page' },
        { text: 'Use the scissors button on a line to start a new page there' },
      ],
    },
    {
      title: 'Make one with AI',
      items: [
        { text: 'Click "AI prompt" and describe your checklist' },
        { text: 'Paste the prompt into Gemini' },
        { text: 'Copy the JSON reply, click "Import" and paste it' },
        { text: 'Export it as PDF or JSON, or copy a share link' },
      ],
    },
  ],
};

export function welcomeDoc(): ChecklistDoc {
  return validateDoc(WELCOME).doc ?? createDoc();
}
