import { A11yOverlayElement } from '../../core/a11y-overlay-element.js';
import {
  computedZIndex,
  findOverlayChromeRoot,
  getPortalOrigin,
  hasOverlayOpenedAfter,
} from '../../core/overlay-registry.js';
import type { FocusTrapOptions } from '../../core/focus-trap.js';
import { TransitionedHide } from '../../core/transitioned-hide.js';
import { bindOutsideDismiss } from '../../core/outside-dismiss.js';
import { doc } from '../../core/safe-dom.js';
import { AnchorBinding } from '../../core/anchor-binding.js';
import { computePosition, untransformedSize, type AnchoredAlign, type AnchoredPlacement, type AnchoredSide } from '../../core/anchored-position.js';

export type { AnchoredAlign, AnchoredPlacement, AnchoredSide } from '../../core/anchored-position.js';
const SIDES: readonly AnchoredSide[] = ['top', 'bottom', 'left', 'right'];
const ALIGNS: readonly AnchoredAlign[] = ['start', 'end'];

/** What `createFocusTrap()` returns: `FocusTrapHelper` fits it. */
export interface AnchoredFocusTrap {
  activate(): void;
  deactivate(opts?: { returnFocus?: boolean }): void;
}

/** Wrappers inserted where their overlay was written, which goes back there on hide. */
const inPlaceWrappers = new WeakSet<HTMLElement>();

/** Shows `el` in the top layer (`popover="manual"`), where the Popover API exists: no clipping, no z-index. */
function showInTopLayer(el: HTMLElement): void {
  if (typeof el.showPopover !== 'function') return;
  el.setAttribute('popover', 'manual');
  try {
    el.showPopover();
  } catch {
    el.removeAttribute('popover'); // not shown (e.g. an older engine's restriction): stays position: fixed in place
  }
}

/** Every shadow root `node` is in, innermost first: the document's own listeners never hear their scroll events. */
function shadowRootsAround(node: Node): Node[] {
  const roots: Node[] = [];
  for (let root = node.getRootNode(); root.nodeType === 11 && 'host' in root; root = (root as ShadowRoot).host.getRootNode()) {
    roots.push(root);
  }
  return roots;
}

/**
 * Base for overlays positioned relative to an anchor element or point
 * (popover, tooltip, dropdown, and — via `A11yMenuOverlayElement` —
 * dropdown-menu/context-menu). `this` (the custom element, holding the
 * consumer's own light-DOM content) is moved into a `wrapper` div appended
 * to `document.body` on show, and moved back out before the wrapper is torn
 * down on hide — the same portal dance `A11yOverlayElement` documents,
 * scoped to this overlay family's extra positioning chrome.
 *
 * The placement math (flip to the opposite side, align, clamp to the
 * viewport) is the pure `computePosition()` of `core/anchored-position.ts`; the
 * outside-click dismissal is `bindOutsideDismiss()`.
 */
export abstract class A11yAnchoredOverlayElement extends A11yOverlayElement {
  static override get observedAttributes(): string[] {
    return ['open', 'anchor', 'placement', 'offset'];
  }

  protected _wrapper: HTMLElement | null = null;
  private _anchorEl: HTMLElement | null = null;
  private _anchorRect: DOMRect | null = null;
  private _focusTrap: AnchoredFocusTrap | null = null;
  private _unbindOutsideDismiss: (() => void) | null = null;
  private _boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private _boundReposition: (() => void) | null = null;
  private _resizeObserver: ResizeObserver | null = null;
  /** A close whose transition is still running. */
  private readonly _closing = new TransitionedHide();
  /** The shadow roots whose scrolling moves the anchor: scroll events don't leave a shadow root. */
  private _scrollRoots: Node[] = [];

  /**
   * Shown where it's written instead of on `<body>` (see `portalsToBody()`): the wrapper is
   * inserted in its place and shown in the top layer with the Popover API, or `position: fixed`
   * in place without it. False here; `<a11y-tooltip portal="none">` turns it on.
   */
  protected get inPlace(): boolean {
    return false;
  }

  protected override portalsToBody(): boolean {
    return !this.inPlace;
  }

  /**
   * The shadow root this element is in, if any: ids are looked up there, not in the document.
   * Only a real shadow root (it has a `host`): a detached fragment (a `<template>` clone, a
   * fragment built before insertion) is not a scope, and the document is searched as before.
   */
  private _shadowScope(): ShadowRoot | null {
    const root = this.getRootNode();
    return root !== this && root.nodeType === 11 /* DOCUMENT_FRAGMENT_NODE */ && 'host' in root ? (root as ShadowRoot) : null;
  }

  /**
   * The element to anchor to: an explicit `.anchorElement` property, or the `anchor="<id>"`
   * attribute, looked up in this element's shadow root when it's in one, else in the document.
   */
  get anchorElement(): HTMLElement | null {
    if (this._anchorEl) return this._anchorEl;
    const id = this.getAttribute('anchor');
    if (!id) return null;
    const scope = this._shadowScope();
    return scope ? scope.getElementById(id) : doc.getElementById(id);
  }

  set anchorElement(el: HTMLElement | null) {
    this._anchorEl = el;
    this._anchorRect = null;
    this.onAnchorChanged();
  }

  /** The anchor element this overlay is wired to, followed when it's replaced or added later. */
  private readonly _anchorBinding = new AnchorBinding({
    resolve: () => this.anchorElement,
    bind: (el) => this.bindAnchor(el),
    unbind: (el) => this.unbindAnchor(el),
    scope: () => this._shadowScope(),
  });

  /** The anchor element currently wired (see `bindAnchor()`). */
  protected get boundAnchor(): HTMLElement | null {
    return this._anchorBinding.element;
  }

  /**
   * Wires the anchor: called with each element that becomes the anchor, whether through the
   * `anchor` attribute, `.anchorElement`, or a new element taking the anchor's id. Subclasses add
   * their listeners and ARIA here (call `super.bindAnchor()`), and undo them in `unbindAnchor()`.
   */
  protected bindAnchor(el: HTMLElement): void {
    this._resizeObserver?.observe(el);
    if (this._wrapper) this.updatePosition();
  }

  /** Undoes `bindAnchor()`, also for an anchor already removed from the page. */
  protected unbindAnchor(el: HTMLElement): void {
    this._resizeObserver?.unobserve(el);
  }

  protected override onConnect(): void {
    this._anchorBinding.sync();
  }

  protected override onDisconnect(): void {
    this.releaseAnchor();
  }

  /** Unwires the anchor and stops following it, until the anchor is set again or the element reconnects. */
  protected releaseAnchor(): void {
    this._anchorBinding.release();
  }

  /** Called whenever the anchor may have changed (`anchor` attribute, `.anchorElement` property). */
  protected onAnchorChanged(): void {
    if (this._connected) this._anchorBinding.sync();
    if (this._wrapper) this.updatePosition();
  }

  protected override onAttributeChanged(name: string): void {
    if (name === 'anchor') this.onAnchorChanged();
    else if (this._wrapper) this.updatePosition(); // placement / offset
  }

  /** Anchors to a fixed viewport point instead of an element (used by context menus). */
  protected setAnchorPoint(x: number, y: number): void {
    this._anchorEl = null;
    this._anchorRect = new DOMRect(x, y, 0, 0);
  }

  /**
   * The `placement` attribute: a side, optionally with `-start` / `-end`. An unknown side falls back
   * to `bottom`, an unknown alignment is dropped. On the top and bottom sides, start and end follow
   * the text direction (see `directionSource()`): `-start` is the right edge in right-to-left text.
   */
  get placement(): AnchoredPlacement {
    const [side, align, ...rest] = (this.getAttribute('placement') ?? '').trim().split('-');
    if (!SIDES.includes(side as AnchoredSide)) return 'bottom';
    return align && !rest.length && ALIGNS.includes(align as AnchoredAlign)
      ? (`${side}-${align}` as AnchoredPlacement)
      : (side as AnchoredSide);
  }

  /** The element whose text direction decides where `-start` / `-end` are: the anchor, else this one. */
  protected directionSource(): Element {
    return this.anchorElement ?? this;
  }

  get offset(): number {
    return this.numberAttr('offset', 8);
  }

  /**
   * Whether this open traps focus: false here. The trap itself comes from `createFocusTrap()`,
   * which `withAnchoredFocusTrap()` (`overlays/core/anchored-focus-trap`) provides along with the
   * `trap-focus` attribute; the base doesn't import it, so a tooltip or menu doesn't bundle it.
   */
  protected wantsFocusTrap(): boolean {
    return false;
  }

  /** The focus trap for `wrapper`, when `wantsFocusTrap()`: none here (see `withAnchoredFocusTrap()`). */
  protected createFocusTrap(_wrapper: HTMLElement): AnchoredFocusTrap | null {
    return null;
  }

  protected createWrapper(): HTMLElement {
    const el = doc.createElement('div');
    el.className = 'a11y-anchored-overlay-wrapper';
    return el;
  }

  protected getContentClass(): string {
    return 'a11y-anchored-overlay-content';
  }

  /**
   * What this overlay was opened from, to tell whether it's nested in another
   * overlay (a tooltip in a modal): the anchor, else where it was authored.
   */
  protected nestingTarget(): Node | null {
    return this.anchorElement ?? getPortalOrigin(this);
  }

  /**
   * It lives on `<body>`, so its own z-index (tooltip 320…) would put it
   * behind the overlay it was opened from (modal 510…). Nested, it records
   * that overlay's z-index as `--a11y-z-parent`, and its CSS stacks it
   * `--a11y-z-nested-<name>` above that.
   */
  private _markNesting(wrapper: HTMLElement): void {
    const root = findOverlayChromeRoot(this.nestingTarget(), this);
    const z = root && root !== wrapper ? computedZIndex(root) : null;
    if (z === null) return;
    wrapper.classList.add('a11y-is-nested');
    wrapper.style.setProperty('--a11y-z-parent', String(z));
  }

  protected override _show(): void {
    // Reopened mid-close: complete that close first (see A11yModalOverlayElement).
    this._closing.flush();
    // Re-shown while already open (e.g. a context menu re-right-clicked
    // elsewhere): drop the current chrome and its listeners, then rebuild.
    if (this._wrapper) this._teardownChrome();

    const wrapper = this.createWrapper();
    this._markNesting(wrapper);
    const inPlace = this.inPlace && !!this.parentNode;
    if (inPlace) {
      this.before(wrapper);
      inPlaceWrappers.add(wrapper);
    } else {
      doc.body.appendChild(wrapper);
    }
    this.classList.add(this.getContentClass());
    this._moveSelfTo(wrapper); // see A11yOverlayElement's class doc on why this isn't a raw appendChild
    this._wrapper = wrapper;
    if (inPlace) showInTopLayer(wrapper);

    this.updatePosition();
    const trap = this.wantsFocusTrap() ? this.createFocusTrap(wrapper) : null;
    this._bindDismissListeners(wrapper, !trap);
    this._bindRepositionListeners(wrapper);

    if (trap) {
      this._focusTrap = trap;
      trap.activate();
    }

    // Skipped if closed before the frame: adding it then would animate a closing overlay back in.
    requestAnimationFrame(() => {
      if (this._wrapper === wrapper) wrapper.classList.add('a11y-is-open');
    });
    if (!this._isShowing) this._onShown();
  }

  protected override _hide(opts?: { immediate?: boolean }): void {
    // Focus already moved elsewhere on the page (e.g. the outside click that closes this landed
    // on a text field): leave it there rather than pulling it back to the trigger.
    const active = doc.activeElement;
    const focusMovedAway = !!this._wrapper && !!active && active !== doc.body && !this._wrapper.contains(active);
    this._unbindActiveListeners({ returnFocus: !focusMovedAway });

    const wrapper = this._wrapper;
    if (!wrapper) {
      if (this._closing.pending) {
        if (opts?.immediate) this._closing.flush();
      } else if (this._isShowing) {
        this._onHidden();
      }
      return;
    }
    this._wrapper = null;

    const finish = (): void => {
      this.classList.remove(this.getContentClass());
      // Detach from the wrapper before it's removed — unless the consumer is
      // removing this element from the document, which must stay removed.
      if (!this._detaching) this._leaveWrapper(wrapper);
      wrapper.remove();
      this._onHidden();
    };
    this._closing.start(wrapper, finish, { immediate: opts?.immediate, leave: () => wrapper.classList.remove('a11y-is-open') });
  }

  private _unbindActiveListeners(opts?: { returnFocus?: boolean }): void {
    this._focusTrap?.deactivate(opts);
    this._focusTrap = null;
    this._unbindDismissListeners();
    this._unbindRepositionListeners();
  }

  private _teardownChrome(): void {
    this._unbindActiveListeners();
    if (this._wrapper) this._leaveWrapper(this._wrapper);
    this._wrapper?.remove();
    this._wrapper = null;
  }

  /** Moves out of `wrapper`: back to where it was written when shown in place, else to `<body>`. */
  private _leaveWrapper(wrapper: HTMLElement): void {
    if (inPlaceWrappers.has(wrapper) && wrapper.parentNode) this._moveSelfBefore(wrapper);
    else this._moveSelfTo(doc.body);
  }

  protected _focusTrapOptions(): FocusTrapOptions {
    return { onDeactivate: () => this.close('escape') };
  }

  updatePosition(): void {
    const anchorRect = this._getAnchorRect();
    if (!anchorRect || !this._wrapper) return;

    const wrapperRect = untransformedSize(this._wrapper);
    const viewportWidth = doc.documentElement.clientWidth;
    const viewportHeight = doc.documentElement.clientHeight;

    const placement = this.placement;
    const position = computePosition({
      anchor: anchorRect,
      size: wrapperRect,
      viewport: { width: viewportWidth, height: viewportHeight },
      placement,
      offset: this.offset,
      // Only an aligned placement reads the direction: `-start` is the right edge in right-to-left text.
      rtl: placement.includes('-') && getComputedStyle(this.directionSource()).direction === 'rtl',
    });
    const { top, left } = position;

    this._wrapper.setAttribute('data-placement', position.placement);
    this._wrapper.style.top = `${top}px`;
    this._wrapper.style.left = `${left}px`;
  }

  private _getAnchorRect(): DOMRect | null {
    if (this.anchorElement) return this.anchorElement.getBoundingClientRect();
    return this._anchorRect;
  }

  private _bindDismissListeners(wrapper: HTMLElement, ownEscape: boolean): void {
    this._unbindOutsideDismiss = bindOutsideDismiss({
      owner: this, // a click in a dropdown opened from inside this popover isn't outside it
      isInside: (path, target) => {
        // The path, not the target: from inside a shadow root, the target is the shadow host.
        const anchor = this.anchorElement;
        return path.includes(wrapper) || (!!anchor && path.includes(anchor)) || wrapper.contains(target) || !!anchor?.contains(target);
      },
      onOutside: () => this.close('outside-click'),
    });

    if (ownEscape) {
      // No focus trap to handle it. Capture phase, before a focus trap's own document listener: Escape
      // dismisses this overlay only (e.g. a tooltip on a button inside a
      // modal), and `preventDefault()` tells every other handler it's taken.
      this._boundKeyDown = (e: KeyboardEvent): void => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        // Capture listeners run in the order they were added, i.e. oldest overlay first:
        // leave Escape to whatever was opened on top of this one.
        if (hasOverlayOpenedAfter(this)) return;
        e.preventDefault();
        this.close('escape');
      };
      doc.addEventListener('keydown', this._boundKeyDown, true);
    }
  }

  private _unbindDismissListeners(): void {
    this._unbindOutsideDismiss?.();
    this._unbindOutsideDismiss = null;
    if (this._boundKeyDown) {
      doc.removeEventListener('keydown', this._boundKeyDown, true);
      this._boundKeyDown = null;
    }
  }

  private _bindRepositionListeners(wrapper: HTMLElement): void {
    this._boundReposition = () => this.updatePosition();
    window.addEventListener('scroll', this._boundReposition, true);
    window.addEventListener('resize', this._boundReposition);
    this._scrollRoots = shadowRootsAround(this.anchorElement ?? this);
    for (const root of this._scrollRoots) root.addEventListener('scroll', this._boundReposition, true);

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(this._boundReposition);
      if (this.boundAnchor) this._resizeObserver.observe(this.boundAnchor);
      this._resizeObserver.observe(wrapper);
    }
  }

  private _unbindRepositionListeners(): void {
    if (this._boundReposition) {
      window.removeEventListener('scroll', this._boundReposition, true);
      window.removeEventListener('resize', this._boundReposition);
      for (const root of this._scrollRoots) root.removeEventListener('scroll', this._boundReposition, true);
      this._scrollRoots = [];
      this._boundReposition = null;
    }
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
  }
}
