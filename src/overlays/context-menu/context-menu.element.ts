import { A11yMenuOverlayElement } from '../core/a11y-menu-overlay-element.js';
import { doc } from '../../core/safe-dom.js';
import { AnchorBinding } from '../../core/anchor-binding.js';

/**
 * A menu that opens at the mouse position on right-click (`contextmenu`) of
 * a trigger element, replacing the browser's native context menu there.
 *
 * ```html
 * <div id="canvas">Right-click me</div>
 * <a11y-context-menu trigger="canvas">
 *   <div role="menuitem">Copy</div>
 *   <div role="menuitem">Paste</div>
 * </a11y-context-menu>
 * ```
 */
export class ContextMenuElement extends A11yMenuOverlayElement {
  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, 'trigger'];
  }

  private _triggerEl: HTMLElement | null = null;
  /** The trigger this menu listens to, followed when it's replaced or added later (see `AnchorBinding`). */
  private readonly _trigger = new AnchorBinding({
    resolve: () => this.triggerElement,
    bind: (trigger) => trigger.addEventListener('contextmenu', this._boundContextMenu),
    unbind: (trigger) => trigger.removeEventListener('contextmenu', this._boundContextMenu),
  });
  private _boundContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    this.setAnchorPoint(e.clientX, e.clientY);
    // Re-right-clicking while already open repositions in place rather than
    // no-op'ing (the `open` attribute wouldn't change, so attributeChangedCallback
    // wouldn't fire) — _show() itself already guards on an existing wrapper.
    if (this.open) this._show();
    else this.open = true;
  };

  /** The element whose `contextmenu` event opens this menu: an explicit `.triggerElement` property, or the `trigger="<id>"` attribute. */
  get triggerElement(): HTMLElement | null {
    if (this._triggerEl) return this._triggerEl;
    const id = this.getAttribute('trigger');
    return id ? doc.getElementById(id) : null;
  }

  set triggerElement(el: HTMLElement | null) {
    this._triggerEl = el;
    if (this._connected) this._trigger.sync();
  }

  protected override onConnect(): void {
    super.onConnect();
    this._trigger.sync(); // now or once it's there
  }

  protected override onDisconnect(): void {
    super.onDisconnect();
    this._trigger.release();
  }

  protected override onAttributeChanged(name: string): void {
    super.onAttributeChanged(name);
    if (name === 'trigger') this._trigger.sync();
  }

  /** Anchored to a point, not an element: its trigger is what it was opened from. */
  protected override nestingTarget(): Node | null {
    return this.triggerElement ?? super.nestingTarget();
  }

  /** Opened at the pointer: the trigger's text direction decides where `-start` / `-end` are. */
  protected override directionSource(): Element {
    return this.triggerElement ?? this;
  }

  protected override createWrapper(): HTMLElement {
    const el = super.createWrapper();
    el.classList.add('a11y-context-menu-wrapper');
    return el;
  }

  protected override getContentClass(): string {
    return 'a11y-context-menu-content';
  }

  /** Detaches from the trigger entirely (unlike `close()`, which just hides the current menu — it can still reopen on the next right-click). */
  dispose(): void {
    this._trigger.release();
    this.close();
  }
}
