import { defineElement } from '../../core/define-element.js';
import type { Content } from '../../core/dom.js';
import { SnackbarElement, type NotifyOptions } from './snackbar.element.js';
import { doc } from '../../core/safe-dom.js';

defineElement('a11y-snackbar', SnackbarElement);

declare global {
  interface HTMLElementTagNameMap {
    'a11y-snackbar': SnackbarElement;
  }
}

export { SnackbarElement, type NotifyOptions };

let cachedRegion: SnackbarElement | null = null;

function getRegion(): SnackbarElement {
  const existing = doc.querySelector<SnackbarElement>('a11y-snackbar');
  if (existing) return existing;
  if (!cachedRegion || !cachedRegion.isConnected) {
    cachedRegion = doc.createElement('a11y-snackbar') as SnackbarElement;
    doc.body.appendChild(cachedRegion);
  }
  return cachedRegion;
}

/**
 * Convenience: finds (or creates) an `<a11y-snackbar>` region and shows a
 * toast in it. Skip this entirely and call `.notify()` on your own
 * `<a11y-snackbar>` element directly if you want explicit control over
 * where it lives in the DOM.
 */
export function notify(message: Content, options: NotifyOptions = {}): void {
  getRegion().notify(message, options);
}

export * from '../../core/overlay-zero-build-exports.js';
