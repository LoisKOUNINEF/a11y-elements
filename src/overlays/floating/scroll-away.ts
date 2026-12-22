/** `<a11y-floating hide-on-scroll>`: slides the element away while the page scrolls down, back on the way up. */

const AWAY_CLASS = 'a11y-floating--scrolled-away';

/**
 * Toggles `el`'s scrolled-away class once the page has scrolled `threshold()`
 * pixels in one direction: on when scrolling down (and not at the top),
 * unless `keepShown()`; off when scrolling up. Returns the function that
 * stops, which also shows `el` again.
 */
export function bindScrollAway(el: HTMLElement, { threshold, keepShown }: { threshold: () => number; keepShown: () => boolean }): () => void {
  let lastY = window.scrollY;
  const onScroll = (): void => {
    const y = window.scrollY;
    const delta = y - lastY;
    if (Math.abs(delta) < threshold()) return;
    lastY = y;
    el.classList.toggle(AWAY_CLASS, delta > 0 && y > 0 && !keepShown());
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', onScroll);
    el.classList.remove(AWAY_CLASS);
  };
}
