import { defineElement } from '../../core/define-element.js';
import type { Content } from '../../core/dom.js';
import { NotificationBannerElement, type NotificationBannerOptions } from './notification-banner.element.js';
import { doc } from '../../core/safe-dom.js';

defineElement('a11y-notification-banner', NotificationBannerElement);

declare global {
  interface HTMLElementTagNameMap {
    'a11y-notification-banner': NotificationBannerElement;
  }
}

export { NotificationBannerElement, type NotificationBannerOptions };

let cachedRegion: NotificationBannerElement | null = null;

function getRegion(): NotificationBannerElement {
  const existing = doc.querySelector<NotificationBannerElement>('a11y-notification-banner');
  if (existing) return existing;
  if (!cachedRegion || !cachedRegion.isConnected) {
    cachedRegion = doc.createElement('a11y-notification-banner') as NotificationBannerElement;
    doc.body.appendChild(cachedRegion);
  }
  return cachedRegion;
}

/**
 * Convenience: finds (or creates) an `<a11y-notification-banner>` region and
 * shows a banner in it. Skip this entirely and call `.notify()` on your own
 * `<a11y-notification-banner>` element directly if you want explicit control
 * over where it lives in the DOM.
 */
export function showNotificationBanner(message: Content, options: NotificationBannerOptions = {}): void {
  getRegion().notify(message, options);
}

export * from '../../core/overlay-zero-build-exports.js';
