/**
 * View-mode keyboard navigation (desktop only, see core/ui/keyboard.ts).
 *
 *   Up / Down             previous / next task (done or not)
 *   Ctrl/Cmd + Up / Down  previous / next unfinished task
 *   Ctrl/Cmd + Enter      toggle: go to the first unfinished task / clear the selection
 *   Enter (no selection)  select the first task (top)
 *   PgUp / Home           first task (top)
 *   PgDn / End            last task (bottom)
 *   Space / Enter         tick or untick the selected task
 *   E                     edit the selected task (switches to Edit mode, cursor in its text)
 *   Esc                   clear the selection, the search and its highlight (SearchBox.resetAll)
 *
 * A search result also becomes the selection (`selectId`), so these keys work right after it.
 *
 * Works on the rendered rows (`[data-view-task]` in DOM order), so it follows the
 * current layout and skips rows hidden by Settings -> Finished tasks -> Hide.
 */
import { tick } from 'svelte';
import { app } from '$core/state/store.svelte';
import { ui } from '$core/state/ui.svelte';
import { hasKeyboard, isTyping } from '$core/ui/keyboard';
import { keepInView } from '$core/ui/scroll';

class KeyboardNav {
  cursorId = $state<string | null>(null);

  private rows(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('[data-view-task]')];
  }

  private async select(row: HTMLElement | undefined) {
    if (!row) return;
    this.cursorId = row.dataset.viewTask ?? null;
    await tick();
    const sheet = row.closest<HTMLElement>('[data-sheet]');
    const strip = sheet?.closest<HTMLElement>('[data-sheet-strip]');
    if (sheet && strip) {
      // Side-by-side sheets: bring the sheet into the strip first (horizontal only).
      const left = sheet.offsetLeft - strip.scrollLeft;
      if (left < 0 || left + sheet.offsetWidth > strip.clientWidth) {
        strip.scrollTo({ left: sheet.offsetLeft - (strip.clientWidth - sheet.offsetWidth) / 2, behavior: 'smooth' });
      }
    }
    keepInView(row);
  }

  move(direction: -1 | 1, onlyOpen: boolean) {
    const rows = this.rows();
    if (!rows.length) return;
    const at = rows.findIndex((r) => r.dataset.viewTask === this.cursorId);
    const candidates = onlyOpen ? (r: HTMLElement) => r.dataset.done !== 'true' : () => true;
    if (at === -1) {
      void this.select(direction === 1 ? rows.find(candidates) : rows.findLast(candidates));
      return;
    }
    for (let i = at + direction; i >= 0 && i < rows.length; i += direction) {
      if (candidates(rows[i])) {
        void this.select(rows[i]);
        return;
      }
    }
  }

  /**
   * Select an item by id without scrolling (the search jump scrolls). A heading has no
   * checkbox, so the first task after it is selected instead.
   */
  selectId(id: string) {
    if (document.querySelector(`[data-view-task="${CSS.escape(id)}"]`)) {
      this.cursorId = id;
      return;
    }
    const heading = document.querySelector(`[data-view-item="${CSS.escape(id)}"]`);
    if (!heading) return;
    const next = this.rows().find((r) => heading.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING);
    this.cursorId = next?.dataset.viewTask ?? null;
  }

  /** Open the selected task in Edit mode with its text field focused. */
  edit() {
    const id = this.cursorId;
    if (!id) return;
    this.clear();
    ui.setMode('edit');
    void app.focusItem(id);
  }

  /** First or last task row (PgUp/Home, PgDn/End, Enter with nothing selected). */
  edge(which: 'first' | 'last') {
    const rows = this.rows();
    void this.select(which === 'first' ? rows[0] : rows[rows.length - 1]);
  }

  firstOpen() {
    const row = this.rows().find((r) => r.dataset.done !== 'true');
    if (row) void this.select(row);
    else app.toast('Everything is done.');
  }

  clear() {
    this.cursorId = null;
  }

  /** Window keydown handler, used by Viewer.svelte. */
  onKeydown = (e: KeyboardEvent) => {
    if (!hasKeyboard() || isTyping(e.target) || e.altKey) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.move(e.key === 'ArrowDown' ? 1 : -1, mod);
    } else if (e.key === 'Enter' && mod) {
      e.preventDefault();
      if (this.cursorId) this.clear();
      else this.firstOpen();
    } else if (e.key === 'PageUp' || e.key === 'Home') {
      e.preventDefault();
      this.edge('first');
    } else if (e.key === 'PageDown' || e.key === 'End') {
      e.preventDefault();
      this.edge('last');
    } else if (e.key === 'Enter' && !this.cursorId) {
      e.preventDefault();
      this.edge('first');
    } else if ((e.key === ' ' || e.key === 'Enter') && this.cursorId) {
      // A focused checkbox already toggles itself on Space.
      if ((e.target as HTMLElement | null)?.matches?.('input[type="checkbox"]') && e.key === ' ') return;
      e.preventDefault();
      app.toggleChecked(this.cursorId);
    } else if ((e.key === 'e' || e.key === 'E') && !mod && this.cursorId) {
      e.preventDefault();
      this.edit();
    } else if (e.key === 'Escape') {
      this.clear();
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
  };
}

export const nav = new KeyboardNav();
