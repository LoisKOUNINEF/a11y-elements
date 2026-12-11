/** The open overlays, in opening order: which one is on top, and how nested ones stack. */
import { composedParent, PASSIVE_REGION_CLASS, state, type Dismissible } from './overlay-state.js';
import { doc, prop } from './safe-dom.js';

/**
 * Tracks every currently-open overlay instance so a consumer's own SPA
 * router (or anything else) can force-dismiss all of them, e.g. on
 * navigation — the framework-agnostic replacement for the old
 * `Lifecycle.onViewUnmount` global hook, which only `notification-banner`
 * used and `snackbar` deliberately opted out of. That asymmetry is
 * preserved: nothing here calls `dismissAllOverlays()` automatically, a
 * consumer wires it into their own navigation event if they want it.
 */
export function registerOpenOverlay(overlay: Dismissible): void {
  state.openOverlays.add(overlay);
}

export function unregisterOpenOverlay(overlay: Dismissible): void {
  state.openOverlays.delete(overlay);
}

/** Open overlays registered after `overlay` (the set keeps opening order). */
function openedAfter(overlay: Dismissible): Dismissible[] {
  const open = Array.from(state.openOverlays);
  const index = open.indexOf(overlay);
  return index === -1 ? [] : open.slice(index + 1);
}

/**
 * Whether another overlay was opened after `overlay` and is still open — so
 * a key press like Escape belongs to that one, the topmost, not to `overlay`.
 */
export function hasOverlayOpenedAfter(overlay: Dismissible): boolean {
  return openedAfter(overlay).length > 0;
}

/**
 * Whether `target` is inside an overlay opened after `overlay` (a dropdown in
 * a popover, a modal opened from it…). That overlay lives in its own chrome
 * on `<body>`, so a click in it is outside `overlay`'s DOM but not outside it
 * as far as the user is concerned.
 */
export function isInsideOverlayOpenedAfter(overlay: Dismissible, target: Node | null): boolean {
  const later = new Set<unknown>(openedAfter(overlay));
  if (later.size === 0) return false;
  for (let node: Node | null = target; node; node = composedParent(node)) {
    if (later.has(node)) return true;
  }
  return false;
}

export function dismissAllOverlays(): void {
  for (const overlay of Array.from(state.openOverlays)) overlay.close('dismiss-all');
}

/**
 * The stacking root (the direct child of `<body>`: a modal's backdrop, an
 * anchored overlay's wrapper, a snackbar region…) of the nearest overlay that
 * `target` sits inside — an open overlay other than `except`, or a passive
 * region. `null` when `target` isn't inside one. Overlays opened from inside
 * another one stack themselves just above this root's z-index.
 */
export function findOverlayChromeRoot(target: Node | null, except?: unknown): HTMLElement | null {
  const body = doc.body;
  let overlay: Element | null = null;
  for (let node: Node | null = target; node; node = composedParent(node)) {
    if (node === body) return null;
    if (node instanceof Element && node !== except && (state.openOverlays.has(node as unknown as Dismissible) || node.classList.contains(PASSIVE_REGION_CLASS))) {
      overlay = node;
      break;
    }
  }
  for (let node: Node | null = overlay; node; node = composedParent(node)) {
    if (prop(node, 'parentNode') === body) return node as HTMLElement;
  }
  return null;
}

/** An element's computed z-index as a number, or `null` when it's `auto` (or not set). */
export function computedZIndex(el: Element): number | null {
  const z = Number.parseInt(getComputedStyle(el).zIndex, 10);
  return Number.isFinite(z) ? z : null;
}
