/**
 * Edit mode without the mouse: when no line has focus, these keys enter the list.
 *   Down / Enter / PgUp / Home   focus the first line
 *   Up / PgDn / End              focus the last line
 * Once a line has focus, ItemNode handles the keys (Enter, Tab, arrows, PgUp/PgDn ...).
 * Desktop only (core/ui/keyboard.ts).
 */
import { app } from '$core/state/store.svelte';
import { hasKeyboard, isTyping } from '$core/ui/keyboard';

export function onEditKeydown(e: KeyboardEvent): void {
  if (!hasKeyboard() || isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
  // Leave buttons alone: Enter on a focused button must press it.
  if ((e.target as HTMLElement | null)?.closest?.('button, a, [role="button"]') && e.key === 'Enter') return;
  if (['ArrowDown', 'Enter', 'PageUp', 'Home'].includes(e.key)) {
    e.preventDefault();
    app.focusEdge('first');
  } else if (['ArrowUp', 'PageDown', 'End'].includes(e.key)) {
    e.preventDefault();
    app.focusEdge('last');
  }
}
