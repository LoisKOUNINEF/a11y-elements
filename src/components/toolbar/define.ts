import { defineElement } from '../../core/define-element.js';
import { ToolbarElement } from './toolbar.element.js';

defineElement('a11y-toolbar', ToolbarElement);

declare global {
  interface HTMLElementTagNameMap {
    'a11y-toolbar': ToolbarElement;
  }
}

export { ToolbarElement };
export * from '../../core/zero-build-exports.js';
