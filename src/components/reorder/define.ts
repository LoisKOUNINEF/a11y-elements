import { defineElement } from '../../core/define-element.js';
import { ReorderElement } from './reorder.element.js';

defineElement('a11y-reorder', ReorderElement);

declare global {
  interface HTMLElementTagNameMap {
    'a11y-reorder': ReorderElement;
  }
}

export { ReorderElement };
export type { ReorderDetail, ReorderEndDetail, ReorderMove } from './reorder.element.js';
export * from '../../core/zero-build-exports.js';
