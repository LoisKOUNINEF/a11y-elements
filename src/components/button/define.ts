import { defineElement } from '../../core/define-element.js';
import { ButtonElement } from './button.element.js';

defineElement('a11y-button', ButtonElement);

declare global {
  interface HTMLElementTagNameMap {
    'a11y-button': ButtonElement;
  }
}

export { ButtonElement };
export * from '../../core/zero-build-exports.js';
