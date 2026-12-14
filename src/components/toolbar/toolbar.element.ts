import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { syncAttr } from '../../core/dom-sync.js';

type Orientation = 'horizontal' | 'vertical';

const ITEM_SELECTOR = 'button, [role="button"], [tabindex]';
/** Containers whose controls belong to another widget, not to this toolbar. */
const NESTED_SELECTOR = '[role="toolbar"], [role="menu"], [role="menubar"], a11y-toolbar, a11y-dropdown, a11y-context-menu';

/** Natively disabled (its own `disabled`, or a disabled `<fieldset>` around it): it can't take focus. */
function isNativelyDisabled(el: Element): boolean {
  try {
    return el.matches(':disabled');
  } catch {
    return el.hasAttribute('disabled');
  }
}

/**
 * Enhances a row of the consumer's own controls into the WAI-ARIA Toolbar
 * pattern:
 *
 * - `role="toolbar"` on itself unless it has a role, and `aria-orientation`
 *   from the `orientation` attribute (`horizontal` by default). The accessible
 *   name (`aria-label` / `aria-labelledby`) and `aria-controls` are yours.
 * - Items are its `button`, `[role="button"]` and `[tabindex]` descendants,
 *   except those inside a nested toolbar or menu, or `hidden`. One of them is
 *   in the Tab order (roving `tabindex`): the last one focused or clicked,
 *   else the first enabled one.
 * - Left/Right (Up/Down when `orientation="vertical"`, Left/Right mirrored in
 *   right-to-left text) move focus, wrapping at the ends; Home/End go to the
 *   first/last item. Natively disabled items (`disabled`, or in a disabled
 *   `<fieldset>`) are skipped; `aria-disabled="true"` ones stay focusable.
 * - Keys with Ctrl/Meta/Alt, Enter, Space, the cross-axis arrows and keys a
 *   control already handled (`preventDefault()`) are left alone, so a menu
 *   button inside keeps its own keys.
 *
 * ```html
 * <a11y-toolbar aria-label="Formatting" aria-controls="note">
 *   <button aria-pressed="false">Bold</button>
 *   <button aria-pressed="false">Italic</button>
 * </a11y-toolbar>
 * ```
 */
export class ToolbarElement extends A11yWrapperElement {
  static get observedAttributes(): string[] {
    return ['orientation'];
  }

  /** The item holding the tab stop, as last chosen. */
  private _stop: HTMLElement | null = null;
  /** Its index among the items when chosen: where to look for the next one once it's removed. */
  private _stopIndex = 0;

  get orientation(): Orientation {
    return this.getAttribute('orientation') === 'vertical' ? 'vertical' : 'horizontal';
  }

  set orientation(value: Orientation) {
    this.setAttribute('orientation', value);
  }

  /** This toolbar's items, in document order. */
  get items(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(ITEM_SELECTOR)].filter((el) => this._owns(el));
  }

  protected override observerInit(): MutationObserverInit {
    return { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'role', 'tabindex'] };
  }

  /** Not inside a nested widget or a `hidden` element between it and this toolbar. */
  private _owns(el: HTMLElement): boolean {
    if (el.hidden) return false;
    for (let node = el.parentElement; node && node !== this; node = node.parentElement) {
      if (node.hidden || node.matches(NESTED_SELECTOR)) return false;
    }
    return true;
  }

  /** The tab stop: the chosen item while it's there and enabled, else the next enabled one. */
  private _resolveStop(items: HTMLElement[]): HTMLElement | null {
    if (!items.length) return null;
    const at = this._stop ? items.indexOf(this._stop) : -1;
    if (at !== -1 && !isNativelyDisabled(items[at]!)) return items[at]!;
    const start = at !== -1 ? at + 1 : Math.min(this._stopIndex, items.length - 1);
    for (let i = 0; i < items.length; i++) {
      const candidate = items[(start + i) % items.length]!;
      if (!isNativelyDisabled(candidate)) return candidate;
    }
    // Every item is disabled (a disabled <fieldset> around the toolbar, say): none is focusable, so
    // keep the stop where it was. Re-enabled from outside, where no mutation reaches us, it's back
    // in the Tab order by itself.
    return at !== -1 ? items[at]! : items[start]!;
  }

  private _setStop(item: HTMLElement, items: HTMLElement[]): void {
    this._stop = item;
    this._stopIndex = Math.max(0, items.indexOf(item));
    for (const el of items) syncAttr(el, 'tabindex', el === item ? '0' : '-1');
  }

  protected override _sync(): void {
    if (!this.hasAttribute('role')) this.setAttribute('role', 'toolbar');
    syncAttr(this, 'aria-orientation', this.orientation);

    const items = this.items;
    const stop = this._resolveStop(items);
    if (stop) this._setStop(stop, items);

    this.wireOnce(this, () => {
      this.listen(this, 'keydown', (e) => this._onKeydown(e as KeyboardEvent));
      this.listen(this, 'focusin', (e) => this._takeStop(e.target));
      // Safari doesn't focus a clicked button: the click alone moves the tab stop.
      this.listen(this, 'click', (e) => this._takeStop(e.target));
    });
  }

  private _takeStop(target: EventTarget | null): void {
    if (!(target instanceof Element)) return;
    const items = this.items;
    const item = items.find((el) => el === target) ?? items.find((el) => el.contains(target));
    if (item && !isNativelyDisabled(item)) this._setStop(item, items);
  }

  private _onKeydown(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const all = this.items;
    const items = all.filter((el) => !isNativelyDisabled(el));
    const index = items.indexOf(e.target as HTMLElement);
    if (index === -1) return;

    const vertical = this.orientation === 'vertical';
    const rtl = !vertical && getComputedStyle(this).direction === 'rtl';
    const prevKey = vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
    const nextKey = vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';

    let next: HTMLElement | undefined;
    if (e.key === prevKey) next = items[(index - 1 + items.length) % items.length];
    else if (e.key === nextKey) next = items[(index + 1) % items.length];
    else if (e.key === 'Home') next = items[0];
    else if (e.key === 'End') next = items[items.length - 1];
    if (!next) return;

    e.preventDefault();
    this._setStop(next, all);
    next.focus();
  }
}
