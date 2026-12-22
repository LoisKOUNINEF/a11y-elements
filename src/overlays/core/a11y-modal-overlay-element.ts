import { A11yOverlayElement } from '../../core/a11y-overlay-element.js';
import { FocusTrapHelper, type FocusTrapOptions } from '../../core/focus-trap.js';
import { inertOutside, lockScroll, unlockScroll } from '../../core/overlay-registry.js';
import { PASSIVE_REGION_CLASS } from '../../core/overlay-state.js';
import { getString } from '../../core/strings.js';
import { whenTransitionDone } from '../../core/transition.js';
import { TransitionedHide } from '../../core/transitioned-hide.js';
import { nextId } from '../../core/ids.js';
import { doc } from '../../core/safe-dom.js';

/**
 * Base for centered/backdrop overlays that always trap focus and lock page
 * scroll: modal, drawer, emergency-dialog. `this` (holding the consumer's
 * own dialog content) is moved into a `.a11y-modal-content` wrapper inside a
 * `.a11y-modal-wrapper`/`.a11y-modal-overlay` backdrop pair on show, and moved back
 * out before that chrome is torn down on hide — same portal dance as
 * `A11yAnchoredOverlayElement`. While open, the rest of `<body>` is `inert`
 * (except toast/banner regions), so nothing behind it can be reached by
 * keyboard or assistive tech.
 *
 * `dismissible` defaults to true when absent, so it's expressed as the
 * inverse presence-attribute `non-dismissible` (booleans read more naturally
 * as "presence enables the thing"; `dismissible="false"` would be the odd
 * one out) — `EmergencyDialogElement` overrides the getter to force it, so
 * that safety property can't be relaxed via the attribute.
 *
 * Accessible name: `dialog-label="…"` (plain text, becomes `aria-label`)
 * when given; otherwise the first heading in the content, referenced via
 * `aria-labelledby` (its own `id` is kept, or a unique one is generated).
 *
 * Description: `dialog-description="…"` (an id, else a selector, looked up
 * inside the content), referenced via `aria-describedby`, so screen readers
 * read that message as the dialog opens.
 *
 * Role: `dialog`, or `alertdialog` where `dialogRole()` says so (an urgent
 * dialog that needs an answer), which screen readers announce as an alert.
 *
 * The close button's name: `close-label="…"`, else `setStrings({ closeDialog })`.
 *
 * Initial focus: `initial-focus="…"` (an id, else a selector, looked up inside
 * the content), else a descendant with `autofocus`, else the first focusable
 * element — the × close button when dismissible.
 *
 * Focus on close returns to the element that had it before opening. When
 * that element has left the page meanwhile, `fallback-focus="…"` (an id, else
 * a selector, looked up in the document) takes it instead of `<body>`.
 */
export abstract class A11yModalOverlayElement extends A11yOverlayElement {
  static override get observedAttributes(): string[] {
    return ['open', 'non-dismissible', 'dialog-label', 'dialog-description', 'close-label', 'initial-focus', 'fallback-focus'];
  }

  protected _backdrop: HTMLElement | null = null;
  protected _wrapper: HTMLElement | null = null;
  private _focusTrap: FocusTrapHelper | null = null;
  private _closeButton: HTMLButtonElement | null = null;
  private _restoreInert: (() => void) | null = null;
  /** A close whose transition is still running. */
  private readonly _closing = new TransitionedHide();
  private _cancelFocusWait: (() => void) | null = null;

  get dismissible(): boolean {
    return !this.boolAttr('non-dismissible');
  }

  get dialogLabel(): string {
    return this.stringAttr('dialog-label');
  }

  /** The `dialog-description` attribute: an id or selector of the content that describes the dialog. */
  get dialogDescription(): string {
    return this.stringAttr('dialog-description');
  }

  /** The `initial-focus` attribute: an id or selector of the element to focus on open. */
  get initialFocus(): string {
    return this.stringAttr('initial-focus');
  }

  /**
   * The `fallback-focus` attribute: an id or selector of the element to focus
   * on close when the one that had focus before opening is gone (removed from
   * the page meanwhile, e.g. a deleted list item's button).
   */
  get fallbackFocus(): string {
    return this.stringAttr('fallback-focus');
  }

  /** The close button's accessible name. */
  get closeLabel(): string {
    return this.stringAttr('close-label', getString('closeDialog'));
  }

  protected override onAttributeChanged(name: string): void {
    if (name === 'close-label') this._relabelCloseButton();
    if (!this._wrapper) return;
    if (name === 'dialog-label' || name === 'dialog-description') this._labelWrapper(this._wrapper);
    else if (name === 'non-dismissible') this._syncCloseButton();
  }

  protected override onStringsChange(): void {
    this._relabelCloseButton();
  }

  protected createBackdrop(): HTMLElement {
    const el = doc.createElement('div');
    el.className = 'a11y-modal-overlay';
    return el;
  }

  protected createWrapper(): HTMLElement {
    const el = doc.createElement('div');
    el.className = 'a11y-modal-wrapper';
    el.setAttribute('role', this.dialogRole());
    el.setAttribute('aria-modal', 'true');
    return el;
  }

  protected getContentClass(): string {
    return 'a11y-modal-content';
  }

  protected focusTrapOptions(): FocusTrapOptions {
    return {
      escapeDeactivates: () => this.dismissible, // asked on each press: `non-dismissible` can change while open
      onDeactivate: () => this.close('escape'),
      initialFocus: () => this._initialFocusTarget(),
      fallbackFocus: () => findByRef(this.fallbackFocus),
    };
  }

  private _initialFocusTarget(): HTMLElement | null {
    return findByRef(this.initialFocus, this) ?? this.querySelector<HTMLElement>('[autofocus]');
  }

  /**
   * The kind of popup this is, for `aria-haspopup` on a button that opens it
   * (as `<a11y-floating controls>` does): `dialog`, `menu`, or `null` for none.
   * An override may read only plain DOM (attributes): it's also read before the element is upgraded.
   */
  get popupRole(): 'dialog' | 'menu' | null {
    return 'dialog';
  }

  /** `alertdialog` for an urgent dialog that needs an answer, announced as an alert; `dialog` otherwise. */
  protected dialogRole(): 'dialog' | 'alertdialog' {
    return 'dialog';
  }

  /** Applies `dialogRole()` to the open dialog; call it when what decides the role changes. */
  protected syncDialogRole(): void {
    this._wrapper?.setAttribute('role', this.dialogRole());
  }

  protected override _show(): void {
    // Reopened while the previous close transition is still running: finish
    // that close now, so its deferred teardown can't later pull `this` out
    // of the chrome built below.
    this._closing.flush();
    if (this._wrapper) return; // already showing

    lockScroll();

    if (this.dismissible) this._prependCloseButton();
    const { backdrop, wrapper } = this._buildDom();
    this._backdrop = backdrop;
    this._wrapper = wrapper;

    this._labelWrapper(wrapper);

    backdrop.addEventListener('click', (e: MouseEvent) => {
      if (e.target === backdrop && this.dismissible) this.close('backdrop');
    });
    // A press on the backdrop of a dialog that stays open would drop focus to <body>, losing
    // screen readers' place: focus the dialog instead, as a native modal <dialog> does.
    backdrop.addEventListener('mousedown', (e: MouseEvent) => {
      if (e.target !== backdrop || this.dismissible) return;
      e.preventDefault();
      if (!wrapper.hasAttribute('tabindex')) wrapper.setAttribute('tabindex', '-1'); // the trap removes it on close
      wrapper.focus();
    });

    // Focus goes to the dialog itself now, and to its first control (or initial focus) once
    // it's shown below: VoiceOver misses a focus given while the dialog is just inserted.
    this._focusTrap = new FocusTrapHelper({ container: wrapper, options: { ...this.focusTrapOptions(), deferInitialFocus: true } });
    this._focusTrap.activate();
    // After the trap took focus inside: inerting the focused trigger first would blur it.
    // Toast/banner regions stay reachable, so their announcements and buttons still work.
    this._restoreInert = inertOutside(backdrop, (el) => el.classList.contains(PASSIVE_REGION_CLASS));

    requestAnimationFrame(() => {
      if (this._wrapper !== wrapper) return; // closed before this frame: don't animate it back in
      backdrop.classList.add('a11y-is-open');
      wrapper.classList.add('a11y-is-open');
      this._cancelFocusWait = whenTransitionDone(wrapper, () => {
        this._cancelFocusWait = null;
        if (this._wrapper === wrapper) this._focusTrap?.focusInitial();
      });
    });

    this._onShown();
  }

  protected override _hide(opts?: { immediate?: boolean }): void {
    const backdrop = this._backdrop;
    const wrapper = this._wrapper;
    if (!backdrop || !wrapper) {
      // Already closing (or closed): an immediate hide just completes it.
      if (opts?.immediate) this._closing.flush();
      return;
    }

    this._cancelFocusWait?.();
    this._cancelFocusWait = null;
    // Before the trap returns focus, which an inert trigger can't take.
    this._restoreInert?.();
    this._restoreInert = null;
    this._focusTrap?.deactivate();
    this._focusTrap = null;
    this._backdrop = null;
    this._wrapper = null;

    const finish = (): void => {
      unlockScroll();
      this._closeButton?.remove();
      this._closeButton = null;
      this.classList.remove(this.getContentClass());
      // Detach from the wrapper before it's removed — unless the consumer is
      // removing this element from the document, which must stay removed.
      if (!this._detaching) this._moveSelfTo(doc.body);
      wrapper.remove();
      backdrop.remove();
      this._onHidden();
    };
    this._closing.start(wrapper, finish, {
      immediate: opts?.immediate,
      leave: () => {
        wrapper.classList.remove('a11y-is-open');
        backdrop.classList.remove('a11y-is-open');
      },
    });
  }

  private _prependCloseButton(): void {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'a11y-modal-close-button';
    btn.textContent = '×';
    btn.setAttribute('aria-label', this.closeLabel);
    btn.addEventListener('click', () => this.close('close-button'));
    this.prepend(btn);
    this._closeButton = btn;
  }

  /** Adds or removes the × button after `non-dismissible` changed while open. */
  private _syncCloseButton(): void {
    if (this.dismissible && !this._closeButton) {
      this._prependCloseButton();
      return;
    }
    const button = this._closeButton;
    if (this.dismissible || !button) return;
    const hadFocus = doc.activeElement === button;
    button.remove();
    this._closeButton = null;
    if (hadFocus && this._wrapper) {
      // Never drop focus to <body>; the trap removes this tabindex on close.
      this._wrapper.setAttribute('tabindex', '-1');
      this._wrapper.focus();
    }
  }

  private _relabelCloseButton(): void {
    this._closeButton?.setAttribute('aria-label', this.closeLabel);
  }

  private _buildDom(): { backdrop: HTMLElement; wrapper: HTMLElement } {
    const backdrop = this.createBackdrop();
    const wrapper = this.createWrapper();
    backdrop.appendChild(wrapper);
    doc.body.appendChild(backdrop);
    this.classList.add(this.getContentClass());
    this._moveSelfTo(wrapper); // see A11yOverlayElement's class doc on why this isn't a raw appendChild
    return { backdrop, wrapper };
  }

  /** Names and describes the dialog. */
  private _labelWrapper(wrapper: HTMLElement): void {
    wrapper.removeAttribute('aria-label');
    wrapper.removeAttribute('aria-labelledby');
    wrapper.removeAttribute('aria-describedby');
    const description = findByRef(this.dialogDescription, this);
    if (description) {
      if (!description.id) description.id = nextId('a11y-dialog-description');
      wrapper.setAttribute('aria-describedby', description.id);
    }
    if (this.dialogLabel) {
      wrapper.setAttribute('aria-label', this.dialogLabel);
      return;
    }
    const heading = this.querySelector<HTMLElement>('h1, h2, h3, h4, h5, h6');
    if (!heading) return;
    if (!heading.id) heading.id = nextId('a11y-dialog-title');
    wrapper.setAttribute('aria-labelledby', heading.id);
  }
}

/**
 * The element `ref` names, inside `scope` if given, else in the document: an id first, else a
 * selector. `null` for an empty or invalid ref.
 */
function findByRef(ref: string, scope?: Element): HTMLElement | null {
  if (!ref) return null;
  const byId = doc.getElementById(ref);
  if (byId && (!scope || scope.contains(byId))) return byId;
  try {
    return (scope ?? doc).querySelector<HTMLElement>(ref);
  } catch {
    return null; // not a valid selector
  }
}
