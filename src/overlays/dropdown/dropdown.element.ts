import { A11yMenuOverlayElement } from '../core/a11y-menu-overlay-element.js';
import { nextId } from '../../core/ids.js';

/**
 * A menu anchored to a trigger element (e.g. a "more actions" button).
 *
 * ```html
 * <button id="actions-btn">Actions</button>
 * <a11y-dropdown anchor="actions-btn">
 *   <div role="menuitem">Edit</div>
 *   <div role="menuitem">Delete</div>
 * </a11y-dropdown>
 * ```
 *
 * The anchor is the trigger: clicking it (or Enter/Space on a real
 * `<button>`) toggles the menu — no click handler to wire yourself — and it
 * gets `aria-haspopup="menu"`, `aria-controls`, and an `aria-expanded` kept
 * in sync with the menu's open state. The menu is labelled by the anchor.
 * ↓ / ↑ on the trigger open the menu with focus on its first / last item.
 */
export class DropdownElement extends A11yMenuOverlayElement {
  /**
   * Whether the menu was open when the trigger was pressed. Where pressing a
   * button focuses it (Chrome, Firefox on Windows), that focus move closes the
   * menu (`focus-out`) before the click, which must then not reopen it.
   */
  private _openAtPress: boolean | null = null;
  private _onTriggerPointerDown = (): void => {
    this._openAtPress = this.open;
  };
  private _onTriggerPointerCancel = (): void => {
    this._openAtPress = null; // the press never became a click
  };
  private _onTriggerClick = (e: MouseEvent): void => {
    // A keyboard or scripted click (`detail` 0) has no press of its own: a press left over from a
    // pointer that was dragged off the trigger must not decide it.
    const wasOpen = e.detail > 0 && this._openAtPress !== null ? this._openAtPress : this.open;
    this._openAtPress = null;
    this.open = !wasOpen;
  };

  /** The menu button's ↓ / ↑: open with focus on the first / last item. */
  private _onTriggerKeyDown = (e: KeyboardEvent): void => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); // no page scroll
    this.openWithFocusOn(e.key === 'ArrowDown' ? 'first' : 'last');
  };

  protected override onConnect(): void {
    if (!this.id) this.id = nextId('a11y-dropdown');
    super.onConnect(); // binds the trigger, now or once it's there
  }

  protected override createWrapper(): HTMLElement {
    const el = super.createWrapper();
    el.classList.add('a11y-dropdown-wrapper');
    const trigger = this.boundAnchor;
    if (trigger?.id) el.setAttribute('aria-labelledby', trigger.id);
    return el;
  }

  protected override getContentClass(): string {
    return 'a11y-dropdown-content';
  }

  protected override _onShown(name?: string): void {
    super._onShown(name);
    this.boundAnchor?.setAttribute('aria-expanded', 'true');
  }

  protected override _onHidden(name?: string): void {
    super._onHidden(name);
    this.boundAnchor?.setAttribute('aria-expanded', 'false');
  }

  protected override bindAnchor(trigger: HTMLElement): void {
    super.bindAnchor(trigger);
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-controls', this.id);
    trigger.setAttribute('aria-expanded', String(this._isShowing));
    trigger.addEventListener('pointerdown', this._onTriggerPointerDown);
    trigger.addEventListener('pointercancel', this._onTriggerPointerCancel);
    trigger.addEventListener('click', this._onTriggerClick);
    trigger.addEventListener('keydown', this._onTriggerKeyDown);
  }

  protected override unbindAnchor(trigger: HTMLElement): void {
    super.unbindAnchor(trigger);
    trigger.removeEventListener('pointerdown', this._onTriggerPointerDown);
    trigger.removeEventListener('pointercancel', this._onTriggerPointerCancel);
    trigger.removeEventListener('click', this._onTriggerClick);
    trigger.removeEventListener('keydown', this._onTriggerKeyDown);
    trigger.removeAttribute('aria-haspopup');
    trigger.removeAttribute('aria-controls');
    trigger.removeAttribute('aria-expanded');
  }
}
