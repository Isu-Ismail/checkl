import { tick } from 'svelte';

/** Open the browser print dialog with the doc title as the default PDF file name. */
export async function printDoc(title: string): Promise<void> {
  await tick();
  const previous = document.title;
  document.title = title || 'Checklist';
  const restore = () => {
    document.title = previous;
    removeEventListener('afterprint', restore);
  };
  addEventListener('afterprint', restore);
  window.print();
}
