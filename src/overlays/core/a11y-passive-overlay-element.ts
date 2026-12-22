import { A11yBaseElement } from '../../core/a11y-base-element.js';
import { forgetPortalOrigin, recordPortalOrigin, syncLiveOwnership } from '../../core/overlay-registry.js';
import { PASSIVE_REGION_CLASS } from '../../core/overlay-state.js';
import type { Content } from '../../core/dom.js';
import { doc } from '../../core/safe-dom.js';

const DEFAULT_MAX_STACK = 3;
/** setTimeout's limit: longer (or `Infinity`) delays overflow to 0 and fire at once. */
const MAX_TIMEOUT_MS = 2_147_483_647;

export type PassiveOverlayPosition = 'top' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export const PASSIVE_OVERLAY_POSITIONS: readonly PassiveOverlayPosition[] = ['top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];

export interface PassiveOverlayItem {
  /** Text, nodes, or markup from `raw()`/`trustedRaw()`. */
  message: Content;
  position?: PassiveOverlayPosition;
  duration?: number;
  actionText?: string;
  onAction?: () => void;
}

/**
 * Base for "region" overlays (snackbar, notification-banner) that don't fit
 * the single open/close model `A11yOverlayElement` covers — a passive region
 * is a persistent live-region container the consumer places once in their
 * HTML, and items are shown/dismissed inside it continuously via `enqueue()`
 * (bounded-concurrency FIFO: at most `max-stack` items — default 3 — shown
 * at once, the rest queued), not toggled as a whole.
 *
 * Items only show while the region is in the document: one enqueued while
 * it's detached waits in the queue. When the region is removed (and not
 * just moved: the check runs a microtask later), every pending auto-dismiss
 * timer is cancelled and `_onRemoved()` runs, so nothing keeps firing for a
 * page that's gone.
 */
export abstract class A11yPassiveOverlayElement<TItem extends PassiveOverlayItem = PassiveOverlayItem> extends A11yBaseElement {
  static get observedAttributes(): string[] {
    return ['max-stack'];
  }

  /**
   * Whether the region is a polite live region, read as items are added. The notice regions turn
   * it off: they announce each message through `announce()` instead (a live item inside a live
   * region is read twice by VoiceOver, its buttons included).
   */
  protected readonly liveRegion: boolean = true;

  protected _queue: TItem[] = [];
  protected _activeCount = 0;
  /** Cancel functions of every running `_autoDismiss()` countdown. */
  private _autoDismissCancels = new Set<() => void>();

  override connectedCallback(): void {
    if (this._isMovingSelf) return; // reparented by our own _moveSelfTo(): not a real connect
    super.connectedCallback();
    const origin = this.parentNode;
    if (origin !== doc.body) {
      this._moveSelfTo(doc.body);
      if (origin instanceof Element) recordPortalOrigin(this, origin);
    }
    if (this.liveRegion) {
      this.setAttribute('aria-live', 'polite');
      this.setAttribute('aria-atomic', 'false');
      this.setAttribute('aria-relevant', 'additions removals');
    }
    this.classList.add(PASSIVE_REGION_CLASS);
    // Created while a modal is open: its dialog owns this region too (aria-owns).
    syncLiveOwnership();
    // A subclass with the hook has its containers now. One without it (written for 1.6) builds them
    // after `super.connectedCallback()` and drains the queue itself.
    if (this.onRegionConnect) {
      this.onRegionConnect();
      this._drainQueue();
    }
  }

  /**
   * Runs on each connect, once the region is in `<body>`: build containers here, and queued items
   * show right after. Without it, a subclass calls `_drainQueue()` itself once its containers exist.
   */
  protected onRegionConnect?(): void;

  override disconnectedCallback(): void {
    if (this._isMovingSelf) return; // reparented by our own _moveSelfTo(): not a real disconnect
    forgetPortalOrigin(this);
    super.disconnectedCallback();
    // A move by the page (a framework reordering nodes) disconnects and
    // reconnects synchronously; only tear down if we're still out afterwards.
    queueMicrotask(() => {
      if (this.isConnected) return;
      this._onRemoved();
      syncLiveOwnership();
    });
  }

  /**
   * Runs once the region has been removed from the document (not just moved).
   * The base cancels every pending auto-dismiss timer; subclasses may also
   * drop their items.
   */
  protected _onRemoved(): void {
    this._cancelAutoDismissTimers();
  }

  /** Stops every pending `_autoDismiss()` countdown without dismissing anything. */
  protected _cancelAutoDismissTimers(): void {
    for (const cancel of Array.from(this._autoDismissCancels)) cancel();
  }

  /** Never re-renders (that would wipe the item containers) — a raised `max-stack` just shows queued items. */
  override attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) return;
    if (name === 'max-stack') this._drainQueue();
  }

  /** How many items may show at once (`max-stack` attribute, default 3); the rest wait in a FIFO queue. */
  get maxStack(): number {
    return Math.max(1, Math.floor(this.numberAttr('max-stack', DEFAULT_MAX_STACK)));
  }

  set maxStack(n: number) {
    this.setAttribute('max-stack', String(Math.max(1, n)));
  }

  /** Alias for `el.maxStack = n`. */
  setMaxStack(n: number): void {
    this.maxStack = n;
  }

  protected enqueue(item: TItem): void {
    this._queue.push(item);
    this._drainQueue();
  }

  protected _onItemDismissed(): void {
    this._activeCount--;
    this._drainQueue();
  }

  /** Shows queued items up to `maxStack`, only while connected (on connect, after `onRegionConnect()` when defined). */
  protected _drainQueue(): void {
    if (!this.isConnected) return;
    while (this._queue.length > 0 && this._activeCount < this.maxStack) {
      const next = this._queue.shift()!;
      this._activeCount++;
      this._showItem(next);
    }
  }

  protected abstract _showItem(item: TItem): void;

  /**
   * The default position set in CSS through `property` (e.g.
   * `:root { --a11y-snackbar-position: top-right; }`), read when an item is
   * shown, or `undefined` when it's unset or not one of `allowed`. Quotes and
   * surrounding spaces are ignored. Also `undefined` without
   * `getComputedStyle` (SSR DOMs).
   */
  protected _cssPosition<P extends PassiveOverlayPosition>(property: string, allowed: readonly P[]): P | undefined {
    if (typeof getComputedStyle !== 'function') return undefined;
    const value = getComputedStyle(this).getPropertyValue(property).trim().replace(/^(['"])(.*)\1$/, '$2').trim();
    return (allowed as readonly string[]).includes(value) ? (value as P) : undefined;
  }

  /**
   * Removes `element` and calls `onDone` after `duration`ms of it being
   * *unattended*: the countdown pauses while the pointer is over the item or
   * focus is inside it (e.g. on its action button), and resumes with the
   * remaining time once both leave (WCAG 2.2.1 — a user reading or reaching
   * for a toast mustn't have it vanish under them). Returns a function that
   * cancels the auto-dismiss entirely.
   */
  protected _autoDismiss(element: HTMLElement, duration: number, onDone: () => void): () => void {
    let remaining = duration;
    let startedAt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let hovered = false;
    let focused = false;

    const run = (): void => {
      if (remaining > MAX_TIMEOUT_MS) return; // `Infinity` or longer than a timer can wait: never auto-dismiss
      startedAt = Date.now();
      timer = setTimeout(() => {
        cancel();
        element.remove();
        onDone();
      }, remaining);
    };
    const pause = (): void => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    };
    const refresh = (): void => {
      if (hovered || focused) pause();
      else if (!timer) run();
    };
    const onEnter = (): void => { hovered = true; refresh(); };
    const onLeave = (): void => { hovered = false; refresh(); };
    const onFocusIn = (): void => { focused = true; refresh(); };
    const onFocusOut = (e: FocusEvent): void => {
      if (element.contains(e.relatedTarget as Node | null)) return;
      focused = false;
      refresh();
    };
    const cancel = (): void => {
      this._autoDismissCancels.delete(cancel);
      if (timer) clearTimeout(timer);
      timer = null;
      element.removeEventListener('mouseenter', onEnter);
      element.removeEventListener('mouseleave', onLeave);
      element.removeEventListener('focusin', onFocusIn);
      element.removeEventListener('focusout', onFocusOut);
    };

    element.addEventListener('mouseenter', onEnter);
    element.addEventListener('mouseleave', onLeave);
    element.addEventListener('focusin', onFocusIn);
    element.addEventListener('focusout', onFocusOut);
    this._autoDismissCancels.add(cancel);
    run();
    return cancel;
  }
}
