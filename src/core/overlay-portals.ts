/** Where each overlay was authored before it moved itself to `<body>`, and cleaning up after that subtree. */
import { composedParent, state } from './overlay-state.js';

/** Remembers where an overlay was authored before it moved itself to `<body>`. */
export function recordPortalOrigin(overlay: Element, origin: Node): void {
  state.portalOrigins.set(overlay, origin);
}

/** Where `overlay` was authored before it moved itself to `<body>`, if it did. */
export function getPortalOrigin(overlay: Element): Node | null {
  return state.portalOrigins.get(overlay) ?? null;
}

/** Drops the record once an overlay leaves the document for real, so it isn't kept alive. */
export function forgetPortalOrigin(overlay: Element): void {
  state.portalOrigins.delete(overlay);
}

/** Whether `node` is `root` or inside it, also through shadow roots (which `contains()` doesn't cross). */
function containsAcrossShadows(root: Node, node: Node): boolean {
  for (let n: Node | null = node; n; n = composedParent(n)) {
    if (n === root) return true;
  }
  return false;
}

/**
 * Overlays move themselves to `<body>`, so removing the subtree they were
 * authored in (a component unmount, an SPA navigation) leaves them behind.
 * Call this with that subtree's root to remove every overlay authored inside
 * it (or directly in it) — it works after `host` has left the document too.
 * Returns how many were removed.
 */
export function removeOverlaysWithin(host: Node): number {
  // An overlay authored inside another one (a tooltip in a modal) records that overlay as its
  // origin, which sits in <body>, not in `host`: keep going until no removed root contains one.
  const roots: Node[] = [host];
  let removed = 0;
  let found = true;
  while (found) {
    found = false;
    for (const [overlay, origin] of Array.from(state.portalOrigins)) {
      if (!roots.some((root) => containsAcrossShadows(root, origin))) continue;
      overlay.remove(); // its disconnectedCallback tears it down and forgets it
      state.portalOrigins.delete(overlay);
      roots.push(overlay);
      removed++;
      found = true;
    }
  }
  return removed;
}
