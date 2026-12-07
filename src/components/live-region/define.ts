import { defineElement } from '../../core/define-element.js';
import { LiveRegionElement } from './live-region.element.js';

defineElement('a11y-live-region', LiveRegionElement);

declare global {
  interface HTMLElementTagNameMap {
    'a11y-live-region': LiveRegionElement;
  }
}

export { LiveRegionElement };
export * from '../../core/zero-build-exports.js';
