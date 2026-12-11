import { state } from './overlay-state.js';
import { doc } from './safe-dom.js';

const NO_SCROLL_CLASS = 'a11y-no-scroll';
const GUTTER_CLASS = 'a11y-no-scroll--gutter';

/**
 * Reference-counted page scroll lock. Every scroll-locking overlay (modal,
 * drawer, emergency-dialog, blocking-loader) calls `lockScroll()` once on
 * show and `unlockScroll()` once when fully hidden, so closing one of two
 * stacked overlays doesn't unlock the page under the one still open.
 *
 * `overflow: hidden` removes a classic (non-overlay) scrollbar, which would
 * widen the page. The gutter class keeps that space reserved, but only when
 * hiding overflow actually widened the root: reserving it on a page without
 * a scrollbar would narrow the page instead. Comparing the root's width
 * before and after (rather than against `innerWidth`) isn't fooled by
 * fractional-zoom rounding or by a gutter the app already reserves.
 */
export function lockScroll(): void {
  if (state.scrollLocks++ !== 0) return;
  const root = doc.documentElement;
  const widthBefore = root.clientWidth;
  root.classList.add(NO_SCROLL_CLASS);
  if (root.clientWidth > widthBefore) root.classList.add(GUTTER_CLASS);
}

export function unlockScroll(): void {
  if (state.scrollLocks === 0) return;
  if (--state.scrollLocks === 0) doc.documentElement.classList.remove(NO_SCROLL_CLASS, GUTTER_CLASS);
}
