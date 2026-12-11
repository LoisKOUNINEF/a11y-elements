import { PASSIVE_OVERLAY_POSITIONS, type PassiveOverlayPosition } from '../core/a11y-passive-overlay-element.js';
import { A11yNoticeRegionElement, type NoticeItem, type NoticeType } from '../core/a11y-notice-region-element.js';
import type { Content } from '../../core/dom.js';
import { doc } from '../../core/safe-dom.js';

export type SnackbarType = NoticeType;

export interface NotifyOptions {
  type?: SnackbarType;
  /** Defaults to `--a11y-snackbar-position` from CSS, else `bottom`. */
  position?: PassiveOverlayPosition;
  duration?: number;
  actionText?: string;
  onAction?: () => void;
  /** Called once the toast is gone: × button, action button (after `onAction`), timeout or `dismissAll()`. */
  onClose?: () => void;
  /** Sets the concurrency limit for this and all future items — sticky on the shared region, same as the `max-stack` attribute. */
  maxStack?: number;
}

type SnackbarItem = NoticeItem;

/**
 * A toast notification region. Auto-dismisses after `duration`ms — default
 * 3000, or 10000 when the toast has an action button (time to reach it) —
 * paused while the toast is hovered or focused. Place one `<a11y-snackbar></a11y-snackbar>` anywhere in your page
 * (it portals itself to `document.body`), then call `.notify(message, options)`
 * on it — or skip placing one entirely and use the `notify()` convenience
 * export from this module, which finds-or-creates one automatically.
 *
 * Each toast shows at its `position` option, else at the position set in CSS
 * with `--a11y-snackbar-position` (`top`, `bottom`, `top-left`, `top-right`,
 * `bottom-left` or `bottom-right`; read when the toast is shown), else at the
 * bottom. Every toast has a round × close button in its top-right corner that
 * dismisses it early (without calling `onAction`). It's named by
 * `dismiss-label="…"`, else `setStrings({ dismiss })`. `onClose` runs
 * whenever a toast that was shown goes away, timeout included. Dismissing the
 * focused toast moves focus on (see `A11yNoticeRegionElement`).
 *
 * While the region stays in the page, toasts finish their own timers
 * regardless of navigation (call `dismissAll()` to clear them). Removing the
 * region from the document drops its toasts, queued ones included, and
 * cancels their timers; re-adding it starts empty.
 */
export class SnackbarElement extends A11yNoticeRegionElement<SnackbarItem> {
  protected readonly block = 'a11y-snackbar';
  protected override readonly atomic = true;
  /** One container per position, created on first use. */
  private _containers = new Map<PassiveOverlayPosition, HTMLElement>();

  override connectedCallback(): void {
    super.connectedCallback();
    this.classList.add('a11y-snackbar-region');
    this._drainQueue();
  }

  notify(message: Content, options: NotifyOptions = {}): void {
    if (options.maxStack) this.setMaxStack(options.maxStack);
    this.enqueue({
      message,
      type: options.type,
      position: options.position,
      duration: options.duration,
      actionText: options.actionText,
      onAction: options.onAction,
      onClose: options.onClose,
    });
  }

  /** Default 3000 ms, or 10000 with an action button (time to reach it). */
  protected override _durationFor(item: SnackbarItem): number {
    return item.duration ?? (item.actionText ? 10_000 : 3000);
  }

  protected _containerFor(item: SnackbarItem): HTMLElement {
    const position =
      (item.position && PASSIVE_OVERLAY_POSITIONS.includes(item.position) ? item.position : undefined) ??
      this._cssPosition('--a11y-snackbar-position', PASSIVE_OVERLAY_POSITIONS) ??
      'bottom';
    let container = this._containers.get(position);
    if (!container) {
      container = doc.createElement('div');
      // `__top` / `__bottom`: the class names of the two containers before corners existed.
      container.className = `a11y-snackbar-region__stack${position === 'top' || position === 'bottom' ? ` a11y-snackbar-region__${position}` : ''}`;
      container.dataset.position = position;
      this._containers.set(position, container);
      this.append(container);
    }
    return container;
  }
}
