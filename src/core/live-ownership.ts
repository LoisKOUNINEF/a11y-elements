import { LIVE_ANNOUNCER_CLASS, onLiveRegionCreated } from './announce.js';
import { syncIdRef } from './dom-sync.js';
import { nextId } from './ids.js';
import { PASSIVE_REGION_CLASS, state, topLayer, type InertLayer } from './overlay-state.js';
import { doc } from './safe-dom.js';

/** The top layer's modal dialog (`aria-modal="true"`): its `keep`, or the first one inside it. */
function modalDialogOf(layer: InertLayer | undefined): Element | null {
  if (!layer) return null;
  if (layer.keep.matches('[aria-modal="true"]')) return layer.keep;
  return layer.keep.querySelector('[aria-modal="true"]');
}

/**
 * Lets the top modal dialog own (`aria-owns`) the live regions at the end of
 * `<body>`: announce()'s regions always, and the toast/banner regions while
 * that layer keeps them usable. Some screen readers (VoiceOver, reportedly)
 * ignore everything outside an `aria-modal` dialog, live regions included:
 * owned, they count as inside it. Only the accessibility tree changes, not
 * the Tab order. Ids the consumer put in `aria-owns` stay. Runs when the
 * layers change and when a region is created while one is open.
 */
export function syncLiveOwnership(): void {
  if (typeof document === 'undefined' || !doc.body) return;
  const top = topLayer();
  const owner = modalDialogOf(top);
  const ids: string[] = [];
  if (owner) {
    for (const child of Array.from(doc.body.children)) {
      const owned =
        child.classList.contains(LIVE_ANNOUNCER_CLASS) ||
        (child.classList.contains(PASSIVE_REGION_CLASS) && !!top?.exempt?.(child));
      if (!owned) continue;
      if (!child.id) child.id = nextId('a11y-live');
      ids.push(child.id);
    }
  }
  const previous = state.liveOwner;
  if (previous && (previous !== owner || !previous.isConnected)) {
    for (const id of state.liveOwned) syncIdRef(previous, 'aria-owns', id, false);
    state.liveOwned = [];
  }
  if (owner) {
    for (const id of state.liveOwned) if (!ids.includes(id)) syncIdRef(owner, 'aria-owns', id, false);
    for (const id of ids) syncIdRef(owner, 'aria-owns', id, true);
  }
  state.liveOwner = owner;
  state.liveOwned = ids;
}

onLiveRegionCreated(syncLiveOwnership);
