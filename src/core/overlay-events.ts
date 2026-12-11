import { doc } from './safe-dom.js';

/**
 * Why an overlay closed: `'escape'`, a click on the `'backdrop'`, the ×
 * `'close-button'`, an `'outside-click'`, focus leaving a menu (`'focus-out'`),
 * a menu `'item'` being activated, `'dismiss-all'` (`dismissAllOverlays()`),
 * the element being `'removed'` from the document while open, or `'api'`:
 * `close()`, `open = false` or removing the `open` attribute.
 */
export type OverlayCloseReason =
  | 'escape'
  | 'backdrop'
  | 'close-button'
  | 'outside-click'
  | 'focus-out'
  | 'item'
  | 'api'
  | 'dismiss-all'
  | 'removed';

export interface OverlayOpenCloseDetail {
  /** The overlay's tag name. */
  name: string;
  /** The overlay element itself. */
  element?: Element;
  /** Only on `a11y-overlay-close`, for overlays opened with `open`. */
  reason?: OverlayCloseReason;
}

export interface OverlayEventExtra {
  element?: Element;
  reason?: OverlayCloseReason;
}

export const OVERLAY_OPEN_EVENT = 'a11y-overlay-open';
export const OVERLAY_CLOSE_EVENT = 'a11y-overlay-close';

/**
 * Standardized replacement for the old `Overlays.overlayOpened/overlayClosed`
 * singleton, which was only called by 4 of the 10 concrete overlays. Every
 * `A11yOverlayElement` dispatches these uniformly. They bubble from the
 * overlay element (so a listener on it, or on `document`, sees them), or fire
 * on `document` when there's no element or it has already left the document.
 */
function emitOverlayEvent(type: string, name: string, extra: OverlayEventExtra): boolean {
  const { element, reason } = extra;
  const detail: OverlayOpenCloseDetail = { name };
  if (element) detail.element = element;
  if (reason) detail.reason = reason;
  const target: EventTarget = element?.isConnected ? element : doc;
  return target.dispatchEvent(new CustomEvent<OverlayOpenCloseDetail>(type, { bubbles: true, detail }));
}

export function emitOverlayOpen(name: string, extra: Omit<OverlayEventExtra, 'reason'> = {}): boolean {
  return emitOverlayEvent(OVERLAY_OPEN_EVENT, name, extra);
}

export function emitOverlayClose(name: string, extra: OverlayEventExtra = {}): boolean {
  return emitOverlayEvent(OVERLAY_CLOSE_EVENT, name, extra);
}
