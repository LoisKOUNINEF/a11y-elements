import { A11yElement } from '../../core/a11y-element.js';
import { el } from '../../core/dom-nodes.js';

/** More would only cost DOM: a placeholder hints at a shape, it doesn't mirror the content line by line. */
const MAX_LINES = 50;

export type SkeletonVariant = 'rect' | 'circle' | 'text';

/**
 * A loading placeholder shape. Zero JS required:
 * `<a11y-skeleton variant="text" lines="3"></a11y-skeleton>`
 */
export class SkeletonElement extends A11yElement {
  static get observedAttributes(): string[] {
    return ['variant', 'width', 'height', 'lines'];
  }

  get variant(): SkeletonVariant {
    const value = this.getAttribute('variant');
    return value === 'circle' || value === 'text' ? value : 'rect';
  }
  set variant(value: SkeletonVariant) {
    this.setAttribute('variant', value);
  }

  /** The number of lines drawn: a whole number from 1 to 50 (`Infinity` or not a number → 1). */
  get lines(): number {
    const lines = this.numberAttr('lines', 1);
    return Number.isFinite(lines) ? Math.min(MAX_LINES, Math.max(1, Math.floor(lines))) : 1;
  }
  set lines(value: number) {
    this.setAttribute('lines', String(value));
  }

  protected override onBeforeRender(): void {
    this.setAttribute('aria-hidden', 'true');
    this.classList.add('a11y-skeleton');
    this.classList.remove('a11y-skeleton--rect', 'a11y-skeleton--circle', 'a11y-skeleton--text');
    this.classList.add(`a11y-skeleton--${this.variant}`);
    this.setCssVar('--a11y-skeleton-width', this.optionalStringAttr('width'));
    this.setCssVar('--a11y-skeleton-height', this.optionalStringAttr('height'));
    this.classList.toggle('a11y-skeleton--multiline', this.variant === 'text' && this.lines > 1);
  }

  protected override render(): Node[] {
    if (this.variant === 'text' && this.lines > 1) {
      return Array.from({ length: this.lines }, () => el('span', { class: 'a11y-skeleton__line' }));
    }
    return [];
  }
}
