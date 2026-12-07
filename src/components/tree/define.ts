import { defineElement } from '../../core/define-element.js';
import { TreeElement } from './tree.element.js';

defineElement('a11y-tree', TreeElement);

declare global {
  interface HTMLElementTagNameMap {
    'a11y-tree': TreeElement;
  }
}

export { TreeElement };
export type { TreeActivateDetail, TreeChangeDetail, TreeSelection, TreeToggleDetail } from './tree.element.js';
export * from '../../core/zero-build-exports.js';
