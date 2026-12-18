import { A11yElement } from '../../core/a11y-element.js';
import { takeHostLabel } from '../../core/wrapper-parts.js';
import { getString } from '../../core/strings.js';
import { el, setAttrs } from '../../core/dom-nodes.js';
import { nextId } from '../../core/ids.js';

/**
 * A progress bar. `<a11y-progress value="50" max="100" label="Uploading…"></a11y-progress>`
 *
 * The old version rendered a real `<label>` wrapping the `<progress>`, relying
 * on HTML's implicit label-wraps-control naming. A custom element can't
 * itself *be* a `<label>`, so the same accessible-name relationship is
 * expressed explicitly instead, via `aria-labelledby` pointing at the visible
 * label text — an equally robust, arguably more explicit equivalent.
 */
export class ProgressElement extends A11yElement {
  static get observedAttributes(): string[] {
    return ['value', 'max', 'label', 'aria-label'];
  }

  private _labelId = nextId('a11y-progress-label');
  /** Created once and patched on every render: replacing the bar on each `value` change would make screen readers lose it. */
  private _label = el('span', { class: 'a11y-progress__label', id: this._labelId });
  private _bar = el('progress', { class: 'a11y-progress__bar' });

  /** `undefined` (an indeterminate bar) when the attribute is missing, empty or not a finite number. */
  get value(): number | undefined {
    const v = this.getAttribute('value');
    if (v == null || v.trim() === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  set value(v: number | undefined) {
    v == null ? this.removeAttribute('value') : this.setAttribute('value', String(v));
  }

  /** 100 unless set to a positive finite number (a native `<progress>` ignores `max <= 0`). */
  get max(): number {
    const max = this.numberAttr('max', 100);
    return Number.isFinite(max) && max > 0 ? max : 100;
  }
  set max(v: number) {
    this.setAttribute('max', String(v));
  }

  /** The host's `aria-label`, moved onto the `<progress>` (see `takeHostLabel()`). */
  private _ariaLabel: string | null = null;

  protected override onBeforeRender(): void {
    this.classList.add('a11y-progress');
  }

  protected override onStringsChange(): void {
    this.update();
  }

  protected override render(): Node[] {
    const { value, max } = this;
    const label = this.optionalStringAttr('label');
    this._ariaLabel = takeHostLabel(this, this._ariaLabel);
    const ariaLabel = this._ariaLabel;

    setAttrs(this._bar, {
      value,
      max,
      'aria-labelledby': label ? this._labelId : null,
      'aria-label': label ? null : ariaLabel ?? getString('progress'),
    });
    if (!label) return [this._bar];
    this._label.textContent = label;
    return [this._label, this._bar];
  }
}
