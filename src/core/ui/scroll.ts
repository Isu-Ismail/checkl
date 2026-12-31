/**
 * Native browser scrolling helpers (no scroll library). Smooth only when the user
 * has not asked for reduced motion.
 */
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const behavior = (): ScrollBehavior => (reducedMotion() ? 'auto' : 'smooth');

/** Scroll a horizontal pages strip by one sheet. */
export function scrollSheets(node: HTMLElement, direction: -1 | 1): void {
  const sheet = node.querySelector<HTMLElement>('[data-sheet]');
  const step = sheet ? sheet.offsetWidth + 24 : node.clientWidth * 0.8;
  node.scrollBy({ left: direction * step, behavior: behavior() });
}

/**
 * Bring an element to the upper third of the screen, below the sticky header:
 * first its horizontal sheet strip (if any) sideways, then the page.
 */
export function scrollToElement(el: HTMLElement): void {
  const sheet = el.closest<HTMLElement>('[data-sheet]');
  const strip = sheet?.closest<HTMLElement>('[data-sheet-strip]');
  if (sheet && strip) {
    const left = sheet.offsetLeft - (strip.clientWidth - sheet.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: behavior() });
  }
  const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
  const offset = header + (innerHeight - header) / 3;
  scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: behavior() });
}

/**
 * Keep an element fully visible while moving through a list (keyboard selection).
 * Unlike `scrollIntoView({ block: 'nearest' })` it knows about the sticky header,
 * so a row hidden under the header counts as off-screen and moving up scrolls too.
 */
export function keepInView(el: HTMLElement, margin = 24): void {
  const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
  const rect = el.getBoundingClientRect();
  const top = header + margin;
  const bottom = innerHeight - margin;
  let delta = 0;
  if (rect.top < top) delta = rect.top - top;
  else if (rect.bottom > bottom) delta = rect.bottom - bottom;
  if (delta !== 0) scrollBy({ top: delta, behavior: behavior() });
}
