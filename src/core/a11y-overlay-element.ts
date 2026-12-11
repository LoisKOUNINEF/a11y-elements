import { A11yElement } from './a11y-element.js';
import {
  registerOpenOverlay,
  unregisterOpenOverlay,
  emitOverlayOpen,
  emitOverlayClose,
  recordPortalOrigin,
  forgetPortalOrigin,
  releaseInert,
  type OverlayCloseReason,
} from './overlay-registry.js';
import { doc } from './safe-dom.js';

/**
 * Base for the overlay family (modal, drawer, popover, tooltip, snackbar,
 * blocking-loader, …). Declarative-first: the `open` attribute/property is
 * the primary interface — `<a11y-modal open>` behaves like native
 * `<dialog open>` — with `show()`/`close()` as thin convenience wrappers
 * around that same attribute, not a separate imperative lifecycle.
 *
 * Unlike `A11yElement`, this base does **not** replace its children with
 * `render()`'s nodes on every attribute change: many overlays (modal, popover,
 * tooltip) wrap real consumer-authored light-DOM children as their content,
 * and replacing the children would destroy that content. Instead, each
 * concrete overlay is fully responsible for its own DOM in `_show()`/`_hide()`
 * — some build/replace generated markup (blocking-loader), some wrap existing
 * children in backdrop/wrapper chrome (modal), some manage a list of
 * programmatically-created items (snackbar). `_onShown()`/`_onHidden()` are
 * the small pieces of behavior every overlay needs regardless: standardized
 * `a11y-overlay-open`/`a11y-overlay-close` events (the old code only fired
 * its equivalent inconsistently — 4 of 10 overlays) and registration with
 * the dismiss-all registry.
 *
 * Body-mounting: on connect, the element moves itself to be a direct child
 * of `document.body` if it isn't already — matching the old framework's
 * constructor-time force-mount — so a `position: fixed` backdrop/wrapper
 * isn't clipped or offset by an ancestor's `overflow`/`transform`. This
 * happens once, independent of `open`/`_show()`/`_hide()` churn. The
 * parent it left is recorded, so `removeOverlaysWithin(host)` can remove it
 * along with the subtree it was authored in.
 *
 * **Reparenting `this`** (modal/anchored overlays move `this` into
 * wrapper/backdrop chrome they build): subclasses must move `this` via
 * `_moveSelfTo()`, never a raw `appendChild`/`insertBefore`. Unguarded, the
 * connectedCallback the move refires would call `_show()` again while the
 * outer `_show()` is still on the stack. See `A11yElement._moveSelfTo()`.
 */
export abstract class A11yOverlayElement extends A11yElement {
  static get observedAttributes(): string[] {
    return ['open'];
  }

  protected _isShowing = false;
  /**
   * True while `disconnectedCallback` tears down an overlay the consumer
   * removed from the document — `_hide()` implementations must then leave
   * `this` detached instead of moving it back to `document.body`.
   */
  protected _detaching = false;
  /** Called once it's hidden (after any close transition), with why it closed: see `close()`. */
  declare onClose?: (reason: OverlayCloseReason) => void;

  /** Why the current close happened, reported by `_onHidden()` — see `close()`. */
  protected _closeReason: OverlayCloseReason = 'api';

  get open(): boolean {
    return this.boolAttr('open');
  }

  set open(value: boolean) {
    this.setBoolAttr('open', value);
  }

  override connectedCallback(): void {
    if (this._isMovingSelf) return; // reparented by our own _moveSelfTo() — not a real connect event
    this._initConnect();
    this._connected = true;
    this._portalToBody();
    this.onConnect?.();
    if (!this.open) return;
    // `<a11y-modal open>` upgraded mid-parse (define script loaded
    // synchronously ahead of the markup) connects before its children are
    // parsed — defer the initial show until the document is, so `_show()`
    // sees the real content (heading, focusable elements).
    if (doc.readyState === 'loading') this.afterParse(() => this._showIfStillOpen());
    else this._show();
  }

  override disconnectedCallback(): void {
    if (this._isMovingSelf) return; // reparented by our own _moveSelfTo() — not a real disconnect event
    if (this._isShowing) {
      this._closeReason = 'removed';
      this._detaching = true;
      try {
        this._hide({ immediate: true });
      } finally {
        this._detaching = false;
      }
    }
    unregisterOpenOverlay(this);
    forgetPortalOrigin(this);
    super.disconnectedCallback();
  }

  override attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue || !this._connected) return;
    if (name !== 'open') {
      this.onAttributeChanged?.(name);
      return;
    }
    if (newValue !== null) this._show();
    else this._hide();
  }

  /**
   * Runs on every *real* connect (not the internal reparenting `_moveSelfTo()`
   * does) — the counterpart of `onDisconnect()`. Subclasses wire anchor/
   * trigger listeners here rather than overriding `connectedCallback`.
   */
  protected onConnect?(): void;

  /** Called for every observed attribute other than `open` that changes while connected. */
  protected onAttributeChanged?(name: string): void;

  private _showIfStillOpen(): void {
    if (this._connected && this.open && !this._isShowing) this._show();
  }

  /** Convenience wrapper — identical to `element.open = true`. */
  show(): void {
    this.open = true;
  }

  /**
   * Same as `element.open = false`, recording why it closed: the reason is
   * passed to `onClose` and to the `a11y-overlay-close` event once hidden.
   * Defaults to `'api'`, as for `open = false`.
   */
  close(reason: OverlayCloseReason = 'api'): void {
    if (this.open) this._closeReason = reason; // a no-op close mustn't label the next one
    this.open = false;
  }

  private _portalToBody(): void {
    const origin = this.parentNode;
    if (origin === doc.body) return;
    this._moveSelfTo(doc.body);
    if (origin instanceof Element) recordPortalOrigin(this, origin);
  }

  /**
   * `A11yElement._moveSelfTo()`, which every reparenting of `this` while
   * building or tearing down wrapper/backdrop chrome must go through.
   */
  protected override _moveSelfTo(newParent: Node): void {
    // Moving into its open chrome (or back to <body>): drop any `inert` a modal
    // opened earlier put on this element while it sat closed in <body>.
    releaseInert(this);
    super._moveSelfTo(newParent);
  }

  /** Build/animate in whatever DOM this overlay needs, then call `_onShown()`. */
  protected abstract _show(): void;

  /**
   * Tear down this overlay's DOM, then call `_onHidden()`. Implementations
   * should gate real removal on a `transitionend` event (not a timeout) to
   * match the CSS-driven animate-out contract, except when `immediate` is
   * set (used when the element is forcibly removed from the document while
   * still open — no animation to wait for).
   */
  protected abstract _hide(opts?: { immediate?: boolean }): void;

  protected _onShown(name: string = this.tagName.toLowerCase()): void {
    this._isShowing = true;
    this._closeReason = 'api';
    registerOpenOverlay(this);
    emitOverlayOpen(name, { element: this });
  }

  /** Marks it hidden, then reports why: the `a11y-overlay-close` event, then `onClose`. */
  protected _onHidden(name: string = this.tagName.toLowerCase()): void {
    const reason = this._closeReason;
    this._closeReason = 'api';
    this._isShowing = false;
    unregisterOpenOverlay(this);
    emitOverlayClose(name, { element: this, reason });
    this.onClose?.(reason);
  }

  /**
   * Unused by overlays — content is managed explicitly by each concrete
   * overlay in `_show()`/`_hide()`, never auto-replaced from `render()`,
   * so that consumer-authored light-DOM children survive. Present only to
   * satisfy `A11yElement`'s abstract contract.
   */
  protected override render(): null {
    return null;
  }
}
