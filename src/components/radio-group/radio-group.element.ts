import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { syncAttr, syncClass } from '../../core/dom-sync.js';
import { ensureFieldset, syncLegend, takeHostLabel } from '../../core/wrapper-parts.js';
import type { ValueElement } from '../../core/value-element.js';

/**
 * Enhances a set of real, consumer-authored `<input type="radio">` options
 * (each already fully accessible on its own, typically inside its own
 * `<label>`) with a wrapping `<fieldset>`/`<legend>` and a delegated change
 * convenience. The consumer is responsible for giving every radio the same
 * `name` (that's what makes them a mutually-exclusive native group — nothing
 * for this element to inject) and any `disabled`/`required` they want.
 *
 * ```html
 * <a11y-radio-group legend="Choose a plan">
 *   <label><input type="radio" name="plan" value="basic"> Basic</label>
 *   <label><input type="radio" name="plan" value="pro"> Pro</label>
 * </a11y-radio-group>
 * ```
 */
export class RadioGroupElement extends A11yWrapperElement implements ValueElement<string> {
  static get observedAttributes(): string[] {
    return ['legend', 'aria-label', 'disabled'];
  }

  declare onChange?: (value: string) => void;

  getValue(): string {
    return this._fieldset()?.querySelector<HTMLInputElement>('.a11y-radio__input:checked')?.value ?? '';
  }

  /**
   * Checks the option with this value (native same-`name` grouping unchecks the others). A value no
   * option has, such as `''`, clears the selection, as `select.value` does.
   */
  setValue(value: string): void {
    const inputs = [...(this._fieldset()?.querySelectorAll<HTMLInputElement>('.a11y-radio__input') ?? [])];
    const match = inputs.find((input) => input.value === value);
    if (match) match.checked = true;
    else for (const input of inputs) input.checked = false;
  }

  /** The host's `aria-label`, moved onto the fieldset (see `takeHostLabel()`). */
  private _ariaLabel: string | null = null;

  private _fieldset(): HTMLFieldSetElement | null {
    return this.querySelector(':scope > fieldset.a11y-radio-group');
  }

  protected override _sync(): void {
    if (!this.querySelector('input[type="radio"]')) return;

    const fieldset = ensureFieldset(this, 'a11y-radio-group');
    for (const input of fieldset.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
      syncClass(input, 'a11y-radio__input', true);
      // The option wrapper carries the pointer cursor and the disabled muting.
      const label = input.closest('label');
      if (label && fieldset.contains(label)) syncClass(label, 'a11y-radio-group__option', true);
    }

    syncAttr(fieldset, 'disabled', this.boolAttr('disabled') ? '' : null);
    this._ariaLabel = takeHostLabel(this, this._ariaLabel);
    syncLegend(fieldset, 'a11y-radio-group', this.optionalStringAttr('legend'), this._ariaLabel);

    this.wireOnce(fieldset, () =>
      this.listen(fieldset, 'change', (e) => {
        const target = e.target as HTMLInputElement;
        if (target.matches('input[type="radio"]') && target.checked) this.onChange?.(target.value);
      }),
    );
  }

}
