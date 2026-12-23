/**
 * Closing an open overlay on a click (or tap) outside it, shared by the
 * anchored overlays and `<a11y-floating>`'s panel.
 */
import type { Dismissible } from './overlay-state.js';
import { isInsideOverlayOpenedAfter } from './overlay-stack.js';
import { doc } from './safe-dom.js';

export interface OutsideDismissOptions {
  /** The overlay as registered as open: a click in an overlay opened after it (a dropdown opened from inside it) isn't outside. */
  owner: Dismissible;
  /** Whether a click, by its composed path and target, landed inside the overlay (or its anchor). */
  isInside: (path: EventTarget[], target: Node) => boolean;
  onOutside: () => void;
}

/**
 * Starts listening for outside clicks; returns the function that stops.
 *
 * Decided in the capture phase, before the click's own handlers, like the
 * browser's own light dismiss (`popover="auto"`): a page that stops the
 * click's propagation doesn't keep the overlay open, and a menu item's
 * handler closing its menu can't make that menu stop counting as opened
 * after the owner first.
 */
export function bindOutsideDismiss({ owner, isInside, onOutside }: OutsideDismissOptions): () => void {
  const onClick = (e: Event): void => {
    const target = e.target as Node;
    if (!isInside(e.composedPath(), target) && !isInsideOverlayOpenedAfter(owner, target)) onOutside();
  };
  // Deferred, so the click or tap that opened the overlay doesn't close it at once.
  const timer = setTimeout(() => doc.addEventListener('click', onClick, true), 0);
  // WebKit with a touch screen (iOS Safari, Linux WebKit) fires no `click` for a tap
  // unless the element tapped or one of its parents has a click listener: one on
  // `document` doesn't count. On <html>, not <body>: a tap below a short <body> lands on <html>.
  // Per binding, not one shared function: the first overlay to close would remove it for all.
  const tapTarget = doc.documentElement;
  const noop = (): void => {};
  tapTarget.addEventListener('click', noop);

  return () => {
    clearTimeout(timer);
    doc.removeEventListener('click', onClick, true);
    tapTarget.removeEventListener('click', noop);
  };
}
