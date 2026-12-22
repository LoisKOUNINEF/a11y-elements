import { A11yNoticeRegionElement, type NoticeItem, type NoticeType } from '../core/a11y-notice-region-element.js';
import { h, type Content } from '../../core/dom.js';
import { doc } from '../../core/safe-dom.js';

export type NotificationBannerType = NoticeType;

export type NotificationBannerPosition = 'top' | 'bottom';

const POSITIONS: readonly NotificationBannerPosition[] = ['top', 'bottom'];

export interface NotificationBannerOptions {
  type?: NotificationBannerType;
  /** Defaults to `--a11y-notification-banner-position` from CSS, else `top`. */
  position?: NotificationBannerPosition;
  actionText?: string;
  onAction?: () => void;
  onClose?: () => void;
  /** Sets the concurrency limit for this and all future items — sticky on the shared region, same as the `max-stack` attribute. */
  maxStack?: number;
}

interface NotificationBannerItem extends NoticeItem {
  position?: NotificationBannerPosition;
}

/**
 * A persistent banner region (unlike `<a11y-snackbar>`, items never
 * auto-dismiss — they stay until the user dismisses them or `dismissAll()`
 * is called). Place one `<a11y-notification-banner>` in your page, then
 * call `.notify(message, options)` on it — or use the `showNotificationBanner()`
 * convenience export, which finds-or-creates one automatically.
 *
 * Banners aren't cleared on navigation by themselves: to clear them, call
 * `dismissAll()` from your own router's navigation hook. Unlike `<a11y-snackbar>` (whose
 * toasts finish their own timers regardless of navigation while the region
 * stays in the page), this asymmetry is intentional, not an oversight — a
 * banner is scoped to the page that raised it, a toast isn't.
 *
 * Each item's close button is named by `dismiss-label="…"`, else
 * `setStrings({ dismiss })`. The action button, if any, dismisses the banner
 * after `onAction`. Dismissing the focused banner moves focus on (see
 * `A11yNoticeRegionElement`), and removing the region closes its banners.
 *
 * Each banner shows at its `position` option, else at the position set in
 * CSS with `--a11y-notification-banner-position` (`top` or `bottom`; read
 * when the banner is shown), else at the top.
 */
export class NotificationBannerElement extends A11yNoticeRegionElement<NotificationBannerItem> {
  protected readonly block = 'a11y-notification-banner';
  private _topContainer!: HTMLElement;
  private _bottomContainer!: HTMLElement;

  protected override onRegionConnect(): void {
    this.classList.add('a11y-notification-banner-region');
    if (!this._topContainer) {
      this._topContainer = doc.createElement('div');
      this._topContainer.className = 'a11y-notification-banner-region__top';
      this._bottomContainer = doc.createElement('div');
      this._bottomContainer.className = 'a11y-notification-banner-region__bottom';
      this.append(this._topContainer, this._bottomContainer);
    }
  }

  /** Shows a banner, or queues it while `max-stack` banners are showing. */
  notify(message: Content, options: NotificationBannerOptions = {}): void {
    this.enqueueNotice(message, options);
  }

  /** @deprecated Renamed `notify()`, as on `<a11y-snackbar>`; removed in 2.0. */
  show(message: Content, options: NotificationBannerOptions = {}): void {
    this.notify(message, options);
  }

  protected _containerFor(item: NotificationBannerItem): HTMLElement {
    const option = item.position;
    const position =
      (option && POSITIONS.includes(option) ? option : undefined) ??
      this._cssPosition('--a11y-notification-banner-position', POSITIONS) ??
      'top';
    return position === 'top' ? this._topContainer : this._bottomContainer;
  }

  /** The buttons sit together in `__actions`. */
  protected override _arrange(el: HTMLElement, message: HTMLElement, action: HTMLElement | null, close: HTMLElement): void {
    el.append(message, h('span', { class: 'a11y-notification-banner__actions' }, action, close));
  }
}
