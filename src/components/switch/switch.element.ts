import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { syncAttr, syncClass } from '../../core/dom-sync.js';
import { ensureControlLabel, syncLabelText } from '../../core/wrapper-parts.js';
import type { ValueElement } from '../../core/value-element.js';

/**
 * Enhances a real `<input type="checkbox">` with `role="switch"` and a
 * wrapping `<label>`, matching {@link CheckboxElement}'s design exactly
 * minus `indeterminate` (switches don't have one).
 *
 * ```html
 * <a11y-switch label="Enable notifications">
 *   <input type="checkbox">
 * </a11y-switch>
 * ```
 */
export class SwitchElement extends A11yWrapperElement implements ValueElement<boolean> {
  static get observedAttributes(): string[] {
    return ['label'];
  }


  declare onChange?: (checked: boolean) => void;

  getValue(): boolean {
    return this._input()?.checked ?? false;
  }

  setValue(checked: boolean): void {
    const input = this._input();
    if (input) input.checked = checked;
  }

  private _input(): HTMLInputElement | null {
    return this.querySelector('input[type="checkbox"]');
  }

  protected override _sync(): void {
    const input = this._input();
    if (!input) return;

    const label = ensureControlLabel(this, input, 'a11y-switch');
    syncClass(input, 'a11y-switch__input', true);
    syncAttr(input, 'role', 'switch');
    syncLabelText(label, 'a11y-switch', this.optionalStringAttr('label'), 'after');

    this.wireOnce(input, () => this.listen(input, 'change', () => this.onChange?.(input.checked)));
  }
}
