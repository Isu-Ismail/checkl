/**
 * Shared keyboard helpers.
 * Shortcuts are for keyboard-and-mouse devices only: on touch screens (phones,
 * tablets) they are switched off and the help button is hidden.
 */
export function hasKeyboard(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine) and (min-width: 768px)').matches;
}

/** True when the key press is going into a text field, so shortcuts must not steal it. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el?.closest) return false;
  return !!el.closest('input:not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable], dialog');
}
