/** Modal layers: what's `inert` behind the top one, and the z-index the passive regions stack above. */
import { LIVE_ANNOUNCER_CLASS } from './announce.js';
import { HIDDEN_TEXT_CLASS } from './hidden-text.js';
import { syncLiveOwnership } from './live-ownership.js';
import { computedZIndex } from './overlay-stack.js';
import { state, topLayer, type InertLayer } from './overlay-state.js';
import { doc } from './safe-dom.js';

const MODAL_LAYER_CLASS = 'a11y-modal-layer-open';
const MODAL_LAYER_Z = '--a11y-z-modal-layer';

/**
 * Makes every child of `<body>` except `keep` (and those `exempt` keeps)
 * `inert`, so keyboard and assistive-tech users can't reach the page behind a
 * modal overlay — a dimmed backdrop only blocks the mouse, and `aria-modal`
 * alone still lets some screen readers wander out.
 *
 * Calls stack: each pushes a layer, and only the topmost open layer decides
 * what's inert, so closing a lower modal (or a modal under a blocking loader)
 * first leaves the page behind the top one inert. `inert` the consumer set
 * themselves is never removed. Returns a function that pops this layer.
 */
export function inertOutside(keep: Element, exempt?: (el: Element) => boolean): () => void {
  const layer: InertLayer = { keep, exempt };
  state.inertLayers.push(layer);
  syncInert();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const index = state.inertLayers.indexOf(layer);
    if (index !== -1) state.inertLayers.splice(index, 1);
    syncInert();
  };
}

/**
 * Removes the `inert` this library put on `el`, if any. Overlays call it as
 * they move into their open chrome: a closed overlay sits in `<body>`, so a
 * modal opened before it inerted it, and it would stay unusable when opened
 * from inside that modal.
 */
export function releaseInert(el: Element): void {
  if (state.inertedByLib.delete(el)) el.removeAttribute('inert');
}

function syncInert(): void {
  const top = topLayer();
  syncModalLayer(top);
  const wanted = new Set<Element>();
  if (top) {
    for (const child of Array.from(doc.body.children)) {
      if (child === top.keep || child.contains(top.keep) || top.exempt?.(child)) continue;
      // announce()'s regions: nothing to reach in them, and inert would silence them.
      if (child.classList.contains(LIVE_ANNOUNCER_CLASS)) continue;
      // Hidden texts: never displayed, and inert would drop them from the names that reference them.
      if (child.classList.contains(HIDDEN_TEXT_CLASS)) continue;
      wanted.add(child);
    }
  }
  for (const el of Array.from(state.inertedByLib)) {
    if (!wanted.has(el)) releaseInert(el);
  }
  for (const el of wanted) {
    if (el.hasAttribute('inert')) continue; // already inert, by us or by the consumer
    el.setAttribute('inert', '');
    state.inertedByLib.add(el);
  }
  syncLiveOwnership();
}

/**
 * While the topmost modal layer keeps passive regions (snackbar,
 * notification-banner) usable, exposes its z-index on `<html>` so their CSS
 * can stack them just above it instead of behind its backdrop. A layer that
 * inerts them too (a blocking loader) keeps them at their usual level.
 */
function syncModalLayer(top: InertLayer | undefined): void {
  const root = doc.documentElement;
  const z = top?.exempt ? computedZIndex(top.keep) : null;
  if (z === null) {
    root.classList.remove(MODAL_LAYER_CLASS);
    root.style.removeProperty(MODAL_LAYER_Z);
    return;
  }
  root.style.setProperty(MODAL_LAYER_Z, String(z));
  root.classList.add(MODAL_LAYER_CLASS);
}
