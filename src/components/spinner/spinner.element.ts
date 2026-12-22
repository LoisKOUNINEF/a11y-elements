import { A11yElement } from '../../core/a11y-element.js';
import { getString } from '../../core/strings.js';
import { el } from '../../core/dom-nodes.js';
import { reflectOptionalStrings } from '../../core/reflect.js';

const STYLE_ATTRS = ['size', 'color', 'duration', 'thickness'] as const;

const CSS_VARS = {
  size: '--a11y-spinner-size',
  color: '--a11y-spinner-color',
  duration: '--a11y-spinner-duration',
  thickness: '--a11y-spinner-thickness',
} as const;

/**
 * A loading spinner. Zero JS required:
 * `<a11y-spinner label="Saving…" size="3rem"></a11y-spinner>`
 */
export class SpinnerElement extends A11yElement {
  static get observedAttributes(): string[] {
    return ['label', ...STYLE_ATTRS];
  }

  // Reflect their attributes (`undefined` when absent): defined by `reflectOptionalStrings()` below.
  declare size?: string;
  declare color?: string;
  declare duration?: string;
  declare thickness?: string;

  private _ring = el('span', { class: 'a11y-spinner__ring', 'aria-hidden': 'true' });

  get label(): string {
    return this.stringAttr('label', getString('loading'));
  }
  set label(value: string) {
    this.setAttribute('label', value);
  }

  protected override onBeforeRender(): void {
    this.setAttribute('role', 'status');
    this.setAttribute('aria-label', this.label);
    this.classList.add('a11y-spinner');

    for (const name of STYLE_ATTRS) this.setCssVar(CSS_VARS[name], this[name]);
  }

  protected override onStringsChange(): void {
    this.update();
  }

  protected override render(): Node {
    return this._ring;
  }
}

reflectOptionalStrings(SpinnerElement, STYLE_ATTRS);
