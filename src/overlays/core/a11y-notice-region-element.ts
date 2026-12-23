import { A11yPassiveOverlayElement, type PassiveOverlayItem } from './a11y-passive-overlay-element.js';
import { announce } from '../../core/announce.js';
import { getString } from '../../core/strings.js';
import { h, type Content } from '../../core/dom.js';
import { doc } from '../../core/safe-dom.js';

export type NoticeType = 'info' | 'success' | 'error' | 'warning';

export interface NoticeItem extends PassiveOverlayItem {
  type?: NoticeType;
  onClose?: () => void;
}

interface ActiveNotice {
  el: HTMLElement;
  item: NoticeItem;
  cancelAutoDismiss: () => void;
}

/**
 * A region of dismissible notices (`<a11y-snackbar>`, `<a11y-notification-banner>`): each one a
 * message, an optional action button and a × button, built here as `{block}`, `{block}__message`,
 * `{block}__action` and `{block}__close`. Subclasses say where an item goes and how long it stays.
 *
 * Dismissing never drops focus to `<body>`: a notice that held it hands it to the next notice's ×,
 * else back to where focus was before it entered the region.
 */
export abstract class A11yNoticeRegionElement<TItem extends NoticeItem = NoticeItem> extends A11yPassiveOverlayElement<TItem> {
  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, 'dismiss-label'];
  }

  /** The BEM block of an item, e.g. `a11y-snackbar`. */
  protected abstract readonly block: string;

  /** Queues a notice from `notify()`'s arguments. A `maxStack` option sets the region's limit, for later notices too. */
  protected enqueueNotice(message: Content, { maxStack, ...item }: Omit<TItem, 'message'> & { maxStack?: number }): void {
    if (maxStack) this.setMaxStack(maxStack);
    this.enqueue({ ...item, message } as TItem);
  }
  protected override readonly liveRegion = false;

  /** @deprecated No effect since 1.7.0: an item's message is announced through `announce()`, without its buttons. Removed in 2.0. */
  protected readonly atomic: boolean = false;

  private _active: ActiveNotice[] = [];
  /** Where focus was before it entered the region: it goes back there once the notice holding it is gone. */
  private _focusOrigin: HTMLElement | null = null;

  /** The container an item goes into. */
  protected abstract _containerFor(item: TItem): HTMLElement;

  /** How long an item stays, in ms; `null`: until dismissed. */
  protected _durationFor(_item: TItem): number | null {
    return null;
  }

  /** Puts the parts in the item; by default one after the other. */
  protected _arrange(el: HTMLElement, message: HTMLElement, action: HTMLElement | null, close: HTMLElement): void {
    el.append(message, ...(action ? [action] : []), close);
  }

  /** The accessible name of each × button: `dismiss-label`, else the `dismiss` string. */
  get dismissLabel(): string {
    return this.stringAttr('dismiss-label', getString('dismiss'));
  }

  override attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    super.attributeChangedCallback(name, oldValue, newValue);
    if (name === 'dismiss-label' && oldValue !== newValue) this._relabelDismissButtons();
  }

  protected override onStringsChange(): void {
    this._relabelDismissButtons();
  }

  constructor() {
    super();
    // On the element itself, once: it never needs removing (and connecting can run twice, nested,
    // when the region moves itself to <body>).
    this.addEventListener('focusin', (e) => {
      const from = e.relatedTarget;
      if (from instanceof HTMLElement && !this.contains(from)) this._focusOrigin = from;
    });
  }

  /** Removes every shown notice (calling its `onClose`, not `onAction`) and drops queued ones silently. */
  dismissAll(): void {
    const hadFocus = this.contains(doc.activeElement);
    this._queue = [];
    this._cancelAutoDismissTimers();
    const toClose = this._active;
    this._active = [];
    this._activeCount = 0;
    for (const { el } of toClose) el.remove();
    if (hadFocus) this._returnFocus(null);
    for (const { item } of toClose) item.onClose?.();
  }

  protected override _onRemoved(): void {
    this.dismissAll();
  }

  protected _showItem(item: TItem): void {
    const block = this.block;
    const type = item.type ?? 'info';
    const el = doc.createElement('div');
    el.className = `${block} ${block}--${type}`;
    const action = item.actionText ? h('button', { type: 'button', class: `${block}__action` }, item.actionText) : null;
    const close = h('button', { type: 'button', class: `${block}__close`, 'aria-label': this.dismissLabel }, '×');
    const message = h('span', { class: `${block}__message` }, item.message);
    this._arrange(el, message, action, close);
    this._containerFor(item).appendChild(el);
    // The item is no live region: only its message is read, once, never its buttons.
    announce(message.textContent ?? '', { politeness: type === 'error' ? 'assertive' : 'polite' });

    const entry: ActiveNotice = { el, item, cancelAutoDismiss: () => {} };
    this._active.push(entry);
    const dismiss = (): void => {
      if (this._remove(entry)) item.onClose?.();
    };
    const duration = this._durationFor(item);
    if (duration !== null) entry.cancelAutoDismiss = this._autoDismiss(el, duration, dismiss);
    action?.addEventListener('click', () => {
      if (!this._remove(entry)) return;
      item.onAction?.();
      item.onClose?.();
    });
    close.addEventListener('click', dismiss);
  }

  /** Takes the notice away (false if it already was), handing focus on if it held it. */
  private _remove(entry: ActiveNotice): boolean {
    if (!this._active.includes(entry)) return false;
    const hadFocus = entry.el.contains(doc.activeElement);
    const shown = this._shownInOrder();
    const index = shown.indexOf(entry.el);
    const next = shown[index + 1] ?? shown[index - 1] ?? null;
    entry.cancelAutoDismiss();
    entry.el.remove();
    this._active = this._active.filter((a) => a !== entry);
    this._onItemDismissed();
    if (hadFocus) this._returnFocus(next);
    return true;
  }

  /** Focus to `next`'s × button, else to where it came from. */
  private _returnFocus(next: HTMLElement | null): void {
    const target = next?.querySelector<HTMLElement>(`.${this.block}__close`) ?? this._focusOrigin;
    if (target?.isConnected) target.focus();
  }

  /** The shown notices, in page order (they can be in several containers). */
  private _shownInOrder(): HTMLElement[] {
    const active = new Set(this._active.map((a) => a.el));
    return [...this.querySelectorAll<HTMLElement>(`.${this.block}`)].filter((el) => active.has(el));
  }

  private _relabelDismissButtons(): void {
    for (const { el } of this._active) el.querySelector(`.${this.block}__close`)?.setAttribute('aria-label', this.dismissLabel);
  }
}
