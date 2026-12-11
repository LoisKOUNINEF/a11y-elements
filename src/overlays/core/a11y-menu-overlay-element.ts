import { focusFromKeyboard, focusReturnTarget, retargetFocusReturn } from '../../core/focus-trap.js';
import { A11yAnchoredOverlayElement } from './a11y-anchored-overlay-element.js';
import { doc } from '../../core/safe-dom.js';

/** Every item role a menu navigates. */
const ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]';
/** How long typeahead keeps the letters typed so far, after the last one. */
const TYPEAHEAD_RESET_MS = 500;

/**
 * Base for menu-shaped anchored overlays (dropdown, context menu): roving
 * tabindex over its items (`role="menuitem"`, `"menuitemcheckbox"` or
 * `"menuitemradio"`) instead of a focus trap, with Arrow/Home/End navigation,
 * typeahead (letters move to the next item whose name starts with them), and
 * Enter/Space activating the focused item.
 *
 * Checkable items keep their `aria-checked` up to date: a click toggles a
 * checkbox item and checks a radio item, unchecking the other radio items of
 * its `role="group"` (or of the menu, outside any group). The item's own click
 * listeners already see the new state; one that calls `preventDefault()`
 * undoes it, as on a native checkbox. Space toggles without closing the menu,
 * so several can be set in a row; a click or Enter toggles and closes.
 *
 * Items are the consumer's own light-DOM children — no `MenuItem[]`/
 * `onSelect` config to keep in sync. Each item is a real element the
 * consumer can attach their own `click` listener to directly; Enter/Space
 * on the focused item triggers a real synthetic `.click()` on it (same
 * "keyboard activation = real click" pattern as `FocusableElement`), and
 * this element auto-closes after any enabled item is clicked, by mouse or
 * keyboard — the one piece of behavior that's still the menu's own to own.
 *
 * Listener (un)binding is manual, not via `this.listen()`: the wrapper is a
 * fresh element built by `_show()` on every open, and `this.listen()`'s
 * cleanup only runs on disconnect — across many open/close cycles that would
 * accumulate dead entries. Binding/unbinding explicitly in `_show()`/`_hide()`
 * (matching `A11yAnchoredOverlayElement`'s own dismiss/reposition listeners)
 * keeps each cycle self-contained.
 *
 * Focus returns to whatever was focused when the menu opened (normally its
 * trigger) when it closes while focus is still inside it — Escape, item
 * activation — but not when focus already moved elsewhere (Tab away, a
 * click on another control).
 */
export abstract class A11yMenuOverlayElement extends A11yAnchoredOverlayElement {
  private _boundMenuKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private _boundFocusOut: ((e: FocusEvent) => void) | null = null;
  private _boundClick: ((e: MouseEvent) => void) | null = null;
  /**
   * Capture phase on the menu: stops a click on an `aria-disabled` item before any listener of the
   * item (or its content) runs, and its default (a link's navigation). The keyboard already skips it.
   */
  private readonly _onCaptureClick = (e: MouseEvent): void => {
    const item = this._itemOf(e.target);
    if (!item) return;
    if (item.getAttribute('aria-disabled') === 'true') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    // Before the item's own listeners, so they read the new state.
    this._pendingCheck = { item, undo: this._check(item) };
  };
  private _returnFocusTo: HTMLElement | null = null;
  /** The checked state a click just changed, to undo if a listener cancels the click. */
  private _pendingCheck: { item: HTMLElement; undo: () => void } | null = null;
  /** True while Space activates an item: a checkable one then keeps the menu open. */
  private _activatingWithSpace = false;
  /** Which item `_show()` focuses: `openWithFocusOn()` can ask for the last. */
  private _focusOnShow: 'first' | 'last' = 'first';
  private _typeahead = '';
  private _typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

  /** Menus always use roving tabindex, never a focus trap. */
  protected override wantsFocusTrap(): boolean {
    return false;
  }

  protected override createWrapper(): HTMLElement {
    const el = super.createWrapper();
    el.setAttribute('role', 'menu');
    return el;
  }

  protected override _show(): void {
    // Captured once per open cycle (a re-show while already open keeps the original).
    if (!this._returnFocusTo) this._returnFocusTo = focusReturnTarget();
    this._unbindMenuKeyboardHandling(); // re-shown while open: drop the previous wrapper's handlers
    super._show();
    this._initRovingTabindex();
    this._bindMenuKeyboardHandling();
    this._focusEdgeItem(this._focusOnShow);
  }

  /**
   * Opens the menu with focus on its first or last enabled item (the menu
   * button's ↓ / ↑), or moves focus there when it's already open.
   */
  protected openWithFocusOn(edge: 'first' | 'last'): void {
    if (this.open && this._wrapper) {
      this._focusEdgeItem(edge);
      return;
    }
    this._focusOnShow = edge;
    try {
      this.open = true;
    } finally {
      this._focusOnShow = 'first';
    }
  }

  protected override _hide(opts?: { immediate?: boolean }): void {
    const focusWasInside = !!this._wrapper?.contains(doc.activeElement);
    this._unbindMenuKeyboardHandling(); // before moving focus, so our own focusout handler doesn't fire
    this._resetTypeahead();
    const returnTo = this._returnFocusTo;
    this._returnFocusTo = null;
    if (focusWasInside && returnTo?.isConnected && !this._detaching) returnTo.focus();
    // Focus is in something opened from this menu (a modal from an item): when that closes,
    // it should come back to this menu's trigger, not to the item, hidden by then.
    else if (!focusWasInside && returnTo?.isConnected && this._wrapper) retargetFocusReturn(this._wrapper, returnTo);
    super._hide(opts);
  }

  private _items(): HTMLElement[] {
    return Array.from(this.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
  }

  /** The menu item `target` is in, if any. */
  private _itemOf(target: EventTarget | null): HTMLElement | null {
    const item = (target as Element | null)?.closest?.<HTMLElement>(ITEM_SELECTOR) ?? null;
    return item && this.contains(item) ? item : null;
  }

  private _isCheckable(item: HTMLElement): boolean {
    const role = item.getAttribute('role');
    return role === 'menuitemcheckbox' || role === 'menuitemradio';
  }

  /**
   * Toggles a checkbox item, or checks a radio item and unchecks the others of
   * its group. Returns a function that puts every state back as it was.
   */
  private _check(item: HTMLElement): () => void {
    const role = item.getAttribute('role');
    if (role !== 'menuitemcheckbox' && role !== 'menuitemradio') return () => {};
    const changed = role === 'menuitemcheckbox' ? [item] : [item, ...this._radioGroupOf(item).filter((r) => r !== item)];
    const before = changed.map((el) => el.getAttribute('aria-checked'));
    if (role === 'menuitemcheckbox') item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
    else changed.forEach((el) => el.setAttribute('aria-checked', String(el === item)));
    return () => changed.forEach((el, i) => el.setAttribute('aria-checked', before[i] ?? 'false'));
  }

  /** The radio items sharing `item`'s nearest `role="group"` (inside the menu), or the menu's ungrouped ones. */
  private _radioGroupOf(item: HTMLElement): HTMLElement[] {
    const groupOf = (el: HTMLElement): Element | null => {
      const group = el.parentElement?.closest('[role="group"]') ?? null;
      return group && this.contains(group) ? group : null;
    };
    const group = groupOf(item);
    return this._items().filter((el) => el.getAttribute('role') === 'menuitemradio' && groupOf(el) === group);
  }

  /** `aria-disabled="true"`, or natively `disabled` (which can't take focus at all). */
  private _isEnabled(el: HTMLElement): boolean {
    return el.getAttribute('aria-disabled') !== 'true' && !el.matches(':disabled');
  }

  private _enabledItems(): HTMLElement[] {
    return this._items().filter((el) => this._isEnabled(el));
  }

  private _initRovingTabindex(): void {
    const first = this._enabledItems()[0];
    this._items().forEach((el) => {
      el.setAttribute('tabindex', el === first ? '0' : '-1');
      // Required on these roles: without it, some screen readers announce no state at all.
      if (this._isCheckable(el) && !el.hasAttribute('aria-checked')) el.setAttribute('aria-checked', 'false');
    });
  }

  /**
   * The next enabled item after (`step` 1) or before (`step` -1) the focused
   * one, wrapping — counted among all items, so it works from a disabled item
   * the pointer focused too. With focus on no item: the first / the last.
   */
  private _adjacentEnabledItem(step: 1 | -1): HTMLElement | undefined {
    const all = this._items();
    const enabled = this._enabledItems();
    const from = all.indexOf(doc.activeElement as HTMLElement);
    if (from === -1) return step === 1 ? enabled[0] : enabled[enabled.length - 1];
    for (let i = 1; i <= all.length; i++) {
      const candidate = all[(from + step * i + all.length * i) % all.length]!;
      if (enabled.includes(candidate)) return candidate;
    }
    return undefined;
  }

  private _focusEdgeItem(edge: 'first' | 'last'): void {
    const enabled = this._enabledItems();
    const target = edge === 'first' ? enabled[0] : enabled[enabled.length - 1];
    if (target) {
      if (edge === 'first') target.focus();
      else this._focusItem(target);
      return;
    }
    // Nothing to roving-tabindex onto — fall back to focusing the menu
    // wrapper itself so focus doesn't stay stranded on whatever triggered
    // the menu, mirroring FocusTrapHelper's empty-container fallback.
    if (this._wrapper) {
      this._wrapper.setAttribute('tabindex', '-1');
      this._wrapper.focus();
    }
  }

  private _focusItemAt(items: HTMLElement[], index: number): void {
    this._focusItem(items[index]);
  }

  /** The accessible name typeahead matches against: `aria-label`, else the text. */
  private _itemName(item: HTMLElement): string {
    return (item.getAttribute('aria-label') ?? item.textContent ?? '').trim().toLowerCase();
  }

  private _resetTypeahead(): void {
    clearTimeout(this._typeaheadTimer);
    this._typeaheadTimer = undefined;
    this._typeahead = '';
  }

  /**
   * Adds `char` to the letters typed so far and focuses the matching item. One
   * letter (or the same one repeated) moves on to the next item starting with
   * it, so repeating it cycles; several letters keep the focused item while it
   * still matches.
   */
  private _typeAhead(char: string): void {
    clearTimeout(this._typeaheadTimer);
    this._typeaheadTimer = setTimeout(() => this._resetTypeahead(), TYPEAHEAD_RESET_MS);
    this._typeahead += char.toLowerCase();
    const repeated = [...this._typeahead].every((c) => c === this._typeahead[0]);
    const prefix = repeated ? this._typeahead[0]! : this._typeahead;
    const items = this._enabledItems();
    const current = items.indexOf(doc.activeElement as HTMLElement);
    const start = repeated ? current + 1 : Math.max(current, 0);
    for (let i = 0; i < items.length; i++) {
      const item = items[(start + i) % items.length]!;
      if (this._itemName(item).startsWith(prefix)) {
        this._focusItem(item);
        return;
      }
    }
  }

  private _focusItem(target: HTMLElement | undefined): void {
    if (!target) return;
    // Every item, disabled ones included: only the focused item may be the Tab stop.
    this._items().forEach((el) => el.setAttribute('tabindex', '-1'));
    target.setAttribute('tabindex', '0');
    focusFromKeyboard(target);
  }

  private _bindMenuKeyboardHandling(): void {
    if (!this._wrapper) return;
    const wrapper = this._wrapper;

    this._boundMenuKeyDown = (e: KeyboardEvent): void => {
      const items = this._enabledItems();
      if (items.length === 0) return;
      const currentIndex = items.indexOf(doc.activeElement as HTMLElement);

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          this._focusItem(this._adjacentEnabledItem(1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          this._focusItem(this._adjacentEnabledItem(-1));
          break;
        case 'Home':
          e.preventDefault();
          this._focusItemAt(items, 0);
          break;
        case 'End':
          e.preventDefault();
          this._focusItemAt(items, items.length - 1);
          break;
        case 'Enter':
        case ' ':
          if (currentIndex >= 0) {
            e.preventDefault();
            this._activatingWithSpace = e.key === ' ';
            try {
              items[currentIndex]!.click();
            } finally {
              this._activatingWithSpace = false;
            }
          }
          break;
        default:
          // A printable character, not a shortcut: typeahead.
          if (/^\S$/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            this._typeAhead(e.key);
          }
      }
    };

    this._boundFocusOut = (e: FocusEvent): void => {
      const related = e.relatedTarget as Node | null;
      if (related && !wrapper.contains(related)) this.close('focus-out');
    };

    this._boundClick = (e: MouseEvent): void => {
      const pending = this._pendingCheck;
      this._pendingCheck = null;
      const item = this._itemOf(e.target);
      if (!item || item.getAttribute('aria-disabled') === 'true') return;
      if (pending?.item === item && e.defaultPrevented) pending.undo();
      if (this._activatingWithSpace && this._isCheckable(item)) return;
      this.close('item');
    };

    wrapper.addEventListener('keydown', this._boundMenuKeyDown);
    wrapper.addEventListener('focusout', this._boundFocusOut);
    wrapper.addEventListener('click', this._boundClick);
    wrapper.addEventListener('click', this._onCaptureClick, true);
  }

  private _unbindMenuKeyboardHandling(): void {
    if (this._wrapper && this._boundMenuKeyDown) this._wrapper.removeEventListener('keydown', this._boundMenuKeyDown);
    if (this._wrapper && this._boundFocusOut) this._wrapper.removeEventListener('focusout', this._boundFocusOut);
    if (this._wrapper && this._boundClick) this._wrapper.removeEventListener('click', this._boundClick);
    this._wrapper?.removeEventListener('click', this._onCaptureClick, true);
    this._boundMenuKeyDown = null;
    this._boundFocusOut = null;
    this._boundClick = null;
  }
}
