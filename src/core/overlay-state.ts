/**
 * The page-wide state behind the overlay modules (`overlay-stack`, `overlay-portals`,
 * `inert-layers`, `live-ownership`, `scroll-lock`), stored on `globalThis` rather than in module
 * scope: each standalone `dist/browser/**\/define.js` bundle inlines its own copy of these modules,
 * so a module-scoped `Set` would give every bundle loaded on the same page its own private registry
 * (and its own scroll-lock count). A `Symbol.for()` key is shared across all of them.
 */
import type { OverlayCloseReason } from './overlay-events.js';
import { prop } from './safe-dom.js';

export interface Dismissible {
  close(reason?: OverlayCloseReason): void;
}

export interface InertLayer {
  keep: Element;
  exempt?: (el: Element) => boolean;
}

interface SharedState {
  openOverlays: Set<Dismissible>;
  scrollLocks: number;
  /** Each body-mounted overlay → the parent it was authored in, for `removeOverlaysWithin()`. */
  portalOrigins: Map<Element, Node>;
  /** Open modal layers (`inertOutside()` calls), bottom to top: only the top one decides what's inert. */
  inertLayers: InertLayer[];
  /** Elements whose `inert` attribute this library set — the only ones it ever removes it from. */
  inertedByLib: Set<Element>;
  /** The top modal dialog that owns the live regions (`aria-owns`), and the region ids it was given. */
  liveOwner: Element | null;
  liveOwned: string[];
}

const STATE_KEY = Symbol.for('a11y-elements/overlay-state');
const store = globalThis as unknown as Record<symbol, SharedState | undefined>;
export const state: SharedState = (store[STATE_KEY] ??= {
  openOverlays: new Set(),
  scrollLocks: 0,
  portalOrigins: new Map(),
  inertLayers: [],
  inertedByLib: new Set(),
  liveOwner: null,
  liveOwned: [],
});
// A state object created by an older bundle on the same page predates these fields.
state.portalOrigins ??= new Map();
state.inertLayers ??= [];
state.inertedByLib ??= new Set();
state.liveOwner ??= null;
state.liveOwned ??= [];

/** The class of the snackbar and notification-banner regions. */
export const PASSIVE_REGION_CLASS = 'a11y-passive-overlay-region';

/** `node`'s parent, or the host of the shadow root it's in: one step up, across shadow boundaries. */
export function composedParent(node: Node): Node | null {
  return prop(node, 'parentNode') ?? (node as ShadowRoot).host ?? null;
}

/** The modal layer on top, the one that decides what's inert. */
export function topLayer(): InertLayer | undefined {
  return state.inertLayers[state.inertLayers.length - 1];
}
