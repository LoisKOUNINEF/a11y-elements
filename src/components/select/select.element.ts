import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { syncClass } from '../../core/dom-sync.js';
import { ensureControlLabel, syncLabelText } from '../../core/wrapper-parts.js';
import type { ValueElement } from '../../core/value-element.js';

/**
 * Enhances a real `<select>` (with real `<option>` children — the browser's
 * own native picker/keyboard handling needs no help) with a wrapping
 * `<label>` and visible label span.
 *
 * ```html
 * <a11y-select label="Country">
 *   <select name="country">
 *     <option value="us">United States</option>
 *     <option value="ca">Canada</option>
 *   </select>
 * </a11y-select>
 * ```
 */
export class SelectElement extends A11yWrapperElement implements ValueElement<string> {
  static get observedAttributes(): string[] {
    return ['label'];
  }


  declare onChange?: (value: string) => void;

  getValue(): string {
    return this._select()?.value ?? '';
  }

  setValue(value: string): void {
    const select = this._select();
    if (select) select.value = value;
  }

  private _select(): HTMLSelectElement | null {
    return this.querySelector('select');
  }

  protected override _sync(): void {
    const select = this._select();
    if (!select) return;

    const label = ensureControlLabel(this, select, 'a11y-select');
    syncClass(select, 'a11y-select__control', true);
    syncLabelText(label, 'a11y-select', this.optionalStringAttr('label'), 'before');

    this.wireOnce(select, () => this.listen(select, 'change', () => this.onChange?.(select.value)));
  }
}
