import { A11yWrapperElement } from './a11y-wrapper-element.js';
import { syncState } from './custom-state.js';
import { prop } from './safe-dom.js';
import { GENERATED_ATTR } from './wrapper-parts.js';
import {
  bindField,
  type FieldBinding,
  type FieldConstraint,
  type FieldControl,
  type FieldMessages,
  type FieldParts,
  type FieldShowOn,
  type FieldState,
  type FieldValidator,
} from './field.js';
import type { ValueElement } from './value-element.js';

/** `value-missing-message` → `valueMissing`, and so on for every native constraint. */
const MESSAGE_ATTRIBUTES: Record<string, FieldConstraint> = {
  'value-missing-message': 'valueMissing',
  'type-mismatch-message': 'typeMismatch',
  'bad-input-message': 'badInput',
  'pattern-mismatch-message': 'patternMismatch',
  'too-short-message': 'tooShort',
  'too-long-message': 'tooLong',
  'range-underflow-message': 'rangeUnderflow',
  'range-overflow-message': 'rangeOverflow',
  'step-mismatch-message': 'stepMismatch',
};

const STATES = ['touched', 'dirty', 'user-invalid'] as const;

/**
 * Marks the prototype of every field element class, a consumer's own subclasses included.
 * `Symbol.for`, so two copies of the library recognise each other's fields.
 */
const FIELD_MARK = Symbol.for('a11y-elements/field');

/** The library's own field tags: they count as fields even before their bundle has loaded. */
const LIBRARY_FIELD_TAGS = ['a11y-input', 'a11y-textarea', 'a11y-file-input'];

/**
 * The closest field element around `el` (itself excluded): a part belongs to it. An upgraded
 * field carries the mark itself, whichever registry defined it (a scoped one included). One not
 * upgraded yet is told by its tag's class in the global registry (during `define()`, the outer
 * field upgrades first), else by being one of the library's tags (its bundle may load later; a
 * field of your own isn't known until it's defined). Through `prop()`: an ancestor can be a
 * `<form>`, whose controls shadow its properties (a symbol can't be shadowed).
 */
function closestField(el: Element): Element | null {
  for (let node = prop(el, 'parentElement'); node; node = prop(node, 'parentElement')) {
    if (FIELD_MARK in node) return node;
    const name = prop(node, 'localName');
    const ctor = customElements.get(name);
    if (ctor ? FIELD_MARK in ctor.prototype : LIBRARY_FIELD_TAGS.includes(name)) return node;
  }
  return null;
}

/**
 * Base for text fields (`<a11y-input>`, `<a11y-textarea>`): wraps a real,
 * consumer-authored control plus optional part children, and hands them to
 * `bindField()` (see `field.ts`), which does the linking and validation.
 *
 * ```html
 * <a11y-input>
 *   <a11y-label>Email</a11y-label>
 *   <input type="email" name="email" required>
 *   <a11y-hint>We never share it.</a11y-hint>
 *   <a11y-error></a11y-error>
 * </a11y-input>
 * ```
 *
 * The native control stays the one that submits (it keeps its `name`) and
 * validates, so the form works before this script loads and nothing is
 * submitted twice. `ElementInternals` makes the host itself a form-associated
 * mirror of it:
 *
 * - `setValidity()` copies the control's validity, anchored to the control,
 *   so `el.validity`, `:invalid` on the host and `form.elements` agree.
 * - Custom states `:state(touched)`, `:state(dirty)` and
 *   `:state(user-invalid)` expose `bindField()`'s state to CSS.
 * - `formResetCallback()` returns the field to pristine on form reset.
 *
 * `show-errors-on="submit"` keeps errors hidden when the field is left, until
 * a submit attempt; `resetValidation()` returns it to pristine from code.
 *
 * Both are feature-detected; where unsupported, style `[aria-invalid="true"]`
 * on the control instead.
 *
 * `V` is the value type of `getValue()`/`setValue()`/`onChange`/`onInput`:
 * the control's `value` string by default. A subclass with another `V`
 * (e.g. `File[]`) must override `readValue()`/`writeValue()`.
 */
export abstract class A11yFieldElement<V = string> extends A11yWrapperElement implements ValueElement<V> {
  static formAssociated = true;

  static get observedAttributes(): string[] {
    return [...Object.keys(MESSAGE_ATTRIBUTES), 'show-errors-on'];
  }

  protected internals: ElementInternals = this.attachInternals();
  private _binding: FieldBinding | null = null;
  private _validators: FieldValidator[] = [];
  /** The messages last handed to the binding, so a sync that changed none doesn't validate twice. */
  private _messagesKey = '';
  /** The `showOn` last handed to the binding, so a sync that didn't change it doesn't validate again. */
  private _showOn: FieldShowOn = 'blur';

  /** Selects the wrapped native control among this element's descendants. */
  protected abstract readonly controlSelector: string;

  /** Called with the control's value on every native `change` event. */
  declare onChange?: (value: V) => void;

  /** Called with the control's value on every native `input` event. */
  declare onInput?: (value: V) => void;

  /** Custom rules, run in order after the native constraints pass; the first message returned is the error. */
  get validators(): FieldValidator[] {
    return this._validators;
  }

  set validators(validators: FieldValidator[]) {
    this._validators = validators;
    this._binding?.setOptions({ validators });
  }

  getValue(): V {
    return this.readValue(this._control());
  }

  /** Sets the value and re-validates. Doesn't mark the field dirty: only the user does. */
  setValue(value: V): void {
    const control = this._control();
    if (!control) return;
    this.writeValue(control, value);
    this._binding?.validate();
  }

  /** Reads the value from the control (`null` before there is one). The default is the control's `value` string: override it for any other `V`. */
  protected readValue(control: FieldControl | null): V {
    return (control?.value ?? '') as V;
  }

  /** Writes the value into the control. The default writes a string `value`: override it for any other `V`. */
  protected writeValue(control: FieldControl, value: V): void {
    control.value = value as string;
  }

  /** The `bindField()` binding of the current control, once there is one. */
  protected get binding(): FieldBinding | null {
    return this._binding;
  }

  /**
   * For a subclass whose own UI commits an edit at once (e.g. removing a file),
   * as leaving the field would: shows the error, unless `show-errors-on="submit"`.
   */
  protected showAfterEdit(): void {
    if (this._readShowOn() === 'blur') this.binding?.show();
    else this.binding?.validate();
  }

  get form(): HTMLFormElement | null {
    return this._control()?.form ?? null;
  }

  get validity(): ValidityState | undefined {
    return this._control()?.validity;
  }

  get validationMessage(): string {
    return this._binding?.state.message ?? '';
  }

  get willValidate(): boolean {
    return this._control()?.willValidate ?? false;
  }

  /** Validates without showing anything or firing `invalid`. */
  checkValidity(): boolean {
    return this._binding?.validate().valid ?? true;
  }

  /** Shows the error (inline when there's an `<a11y-error>`, else the browser's bubble) and focuses an invalid control. */
  reportValidity(): boolean {
    const binding = this._binding;
    if (!binding) return true;
    const { valid } = binding.show();
    if (valid) return true;
    if (this._part('a11y-error')) binding.control.focus();
    else binding.control.reportValidity();
    return false;
  }

  /**
   * Back to pristine: not touched, not edited, error hidden. The value is
   * kept, so clear it first (e.g. `setValue('')`) when a form empties a field
   * itself after a successful submit, then call this.
   */
  resetValidation(): void {
    this._binding?.reset();
  }

  formResetCallback(): void {
    // Runs before the native control's own value reset (the host comes first in tree order).
    // `bindField()` also resets on its control's form `reset` event, for use without this element:
    // the two resets are idempotent, so running both is harmless.
    setTimeout(() => this._binding?.reset());
  }

  /**
   * The host was disabled or enabled through a `<fieldset disabled>` ancestor,
   * which changes nothing this element watches. A disabled control counts as
   * valid: re-validate, so its error hides while it's disabled and comes back
   * (with the host's validity) once it's enabled. Doesn't change whether
   * errors are shown.
   */
  formDisabledCallback(_disabled: boolean): void {
    this._binding?.validate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._binding?.destroy();
    this._binding = null;
  }

  protected _control(): FieldControl | null {
    return this.querySelector<FieldControl>(this.controlSelector);
  }

  /** The first part with this tag that belongs to this field, not to a nested one. */
  private _part(tag: string): HTMLElement | null {
    return this._parts(tag)[0] ?? null;
  }

  private _parts(tag: string): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(tag)].filter(
      // Markup a subclass generates (e.g. `<a11y-file-input>`'s browse `<label>`) is never a part.
      (el) => closestField(el) === this && !el.closest(`[${GENERATED_ATTR}]`),
    );
  }

  private _fieldParts(control: FieldControl): FieldParts {
    return {
      control,
      label: this._label(),
      hints: this._parts('a11y-hint'),
      error: this._part('a11y-error'),
      counter: this._part('a11y-counter'),
    };
  }

  /**
   * `<a11y-label>` renders a real `<label>`, linked with native `for`. Its
   * `label` getter builds it on demand, even before that element's own
   * connect, so the link doesn't wait for another sync. Duck-typed: the label
   * may come from another bundle. Until `<a11y-label>` is defined, the host
   * itself is linked with `aria-labelledby`.
   */
  private _label(): HTMLElement | null {
    const part = this._part('a11y-label') as (HTMLElement & { label?: HTMLLabelElement }) | null;
    if (part) return part.label instanceof HTMLLabelElement ? part.label : part;
    return this._parts('label')[0] ?? null;
  }

  private _messages(): FieldMessages {
    const messages: FieldMessages = {};
    for (const [attribute, constraint] of Object.entries(MESSAGE_ATTRIBUTES)) {
      const value = this.getAttribute(attribute);
      if (value) messages[constraint] = value;
    }
    return messages;
  }

  /** `show-errors-on="submit"` → `'submit'`; absent or any other value keeps the default. */
  private _readShowOn(): FieldShowOn {
    return this.getAttribute('show-errors-on') === 'submit' ? 'submit' : 'blur';
  }

  protected override _sync(): void {
    const control = this._control();
    if (this._binding && this._binding.control !== control) {
      this._binding.destroy();
      this._binding = null;
    }
    if (!control) {
      // Nothing left to mirror: a host still flagged invalid would block its form for good.
      this._clearMirror();
      return;
    }

    const parts = this._fieldParts(control);
    const messages = this._messages();
    const messagesKey = JSON.stringify(messages);
    const showOn = this._readShowOn();
    if (this._binding) {
      // `setOptions()` re-validates too: only when a message attribute or `show-errors-on` changed.
      if (messagesKey !== this._messagesKey) this._binding.setOptions({ messages });
      if (showOn !== this._showOn) this._binding.setOptions({ showOn });
      this._binding.sync(parts);
    } else {
      this._binding = bindField(parts, {
        validators: this._validators,
        messages,
        showOn,
        onStateChange: (state) => this._mirror(control, state),
      });
    }
    this._messagesKey = messagesKey;
    this._showOn = showOn;

    this.wireOnce(control, () => {
      this.listen(control, 'change', () => this.onChange?.(this.readValue(control)));
      this.listen(control, 'input', () => this.onInput?.(this.readValue(control)));
    });
    this.wireOnce(this, () =>
      // The mirrored validity makes the host fire its own `invalid` on submit, which would show a second bubble.
      this.listen(this, 'invalid', (event) => {
        if (this._part('a11y-error')) event.preventDefault();
      }),
    );
  }

  private _clearMirror(): void {
    const { internals } = this;
    if (typeof internals.setValidity === 'function') internals.setValidity({});
    for (const name of STATES) syncState(internals, name, false);
  }

  private _mirror(control: FieldControl, state: FieldState): void {
    const { internals } = this;
    if (typeof internals.setValidity === 'function') {
      if (state.valid) internals.setValidity({});
      else internals.setValidity(validityFlags(control.validity), state.message || control.validationMessage || ' ', control);
    }
    const on = { touched: state.touched, dirty: state.dirty, 'user-invalid': state.showError };
    for (const name of STATES) syncState(internals, name, on[name]);
  }

  protected override onStringsChange(): void {
    const control = this._control();
    if (control && this._binding) this._binding.sync(this._fieldParts(control));
  }
}

(A11yFieldElement.prototype as unknown as Record<symbol, boolean>)[FIELD_MARK] = true;

function validityFlags(validity: ValidityState): ValidityStateFlags {
  const flags: ValidityStateFlags = {};
  for (const key of [...Object.values(MESSAGE_ATTRIBUTES), 'customError'] as (keyof ValidityStateFlags)[]) {
    if (validity[key]) flags[key] = true;
  }
  return flags;
}
