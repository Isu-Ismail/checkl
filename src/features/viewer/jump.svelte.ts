import { tick } from 'svelte';
import { scrollToElement } from '$core/ui/scroll';

/** Which item the last search jump landed on (briefly highlighted in ViewItem). */
class JumpState {
  highlightId = $state<string | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  async to(id: string) {
    await tick();
    const el = document.querySelector<HTMLElement>(`[data-view-item="${CSS.escape(id)}"]`);
    if (!el) return;
    scrollToElement(el);
    this.highlightId = id;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.highlightId = null), 2200);
  }

  clear() {
    clearTimeout(this.timer);
    this.highlightId = null;
  }
}

export const jump = new JumpState();
