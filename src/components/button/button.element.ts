import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { announce } from '../../core/announce.js';
import { syncAttr, syncIdRef, syncText } from '../../core/dom-sync.js';
import { nextId } from '../../core/ids.js';
import { doc } from '../../core/safe-dom.js';
import { getString } from '../../core/strings.js';

/** Inline, so the reason stays hidden even on a page without this element's stylesheet. */
const VISUALLY_HIDDEN: Record<string, string> = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: '0',
  border: '0',
  overflow: 'hidden',
  'clip-path': 'inset(50%)',
  'white-space': 'nowrap',
};

/**
 * Enhances one real, consumer-authored `<button>` (a direct child) with the
 * states a native button can't express accessibly on its own:
 *
 * - **Unavailable, with a reason** — `disabled-reason="…"`. Unlike `disabled`,
 *   the button stays in the tab order, so keyboard and screen-reader users
 *   still find it and learn why it can't be used: it gets
 *   `aria-disabled="true"`, the reason as its description (a visually hidden
 *   sibling, linked through `aria-describedby`, keeping the button's own
 *   ids), and clicks do nothing. Enter, Space and a form's implicit
 *   submission all go through `click`, so they're blocked too.
 * - **Busy** — `busy`. Unavailable the same way (no double submit),
 *   `aria-busy="true"`, a spinner drawn by CSS (`::after`, nothing added to
 *   the button's content or name), and one polite announcement of
 *   `busy-label` (else `setStrings({ working })`) each time it starts.
 *
 * Without either attribute, the button is left exactly as authored. An
 * `aria-disabled` the consumer set themselves is never removed.
 *
 * ```html
 * <a11y-button disabled-reason="Type or paste JSON first.">
 *   <button type="button">Copy</button>
 * </a11y-button>
 * ```
 *
 * A toggle needs nothing from this element: put `aria-pressed` on the
 * button and flip it in your click handler.
 */
export class ButtonElement extends A11yWrapperElement {
  static get observedAttributes(): string[] {
    return ['disabled-reason', 'busy', 'busy-label'];
  }

  /** The visually hidden reason, a sibling of the button: inside it, it would join the button's name. */
  private _reason: HTMLElement | null = null;
  /** Whether the current `aria-disabled="true"` is ours to remove. */
  private _ownsDisabled = false;
  /** Whether `busy` was on at the last sync, so the announcement is made once per busy period (a move doesn't repeat it). */
  private _wasBusy = false;
  private _warnedUnnamed = false;

  get disabledReason(): string {
    return this.stringAttr('disabled-reason').trim();
  }
  set disabledReason(value: string) {
    value ? this.setAttribute('disabled-reason', value) : this.removeAttribute('disabled-reason');
  }

  get busy(): boolean {
    return this.boolAttr('busy');
  }
  set busy(value: boolean) {
    this.setBoolAttr('busy', value);
  }

  /** Whether clicks, Enter and Space are currently blocked. */
  get unavailable(): boolean {
    return this.busy || this.disabledReason !== '';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Capture phase on the host: before any click listener on the button, its content, or
    // between the button and the host, and before the button's own activation (form submission).
    this.listen(
      this,
      'click',
      (e) => {
        const button = this._button();
        if (!this.unavailable || !button || !(e.target instanceof Node) || !button.contains(e.target)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    );
    this.afterParse(() => this._warnIfUnnamed()); // while the page is parsing, the content may not be there yet
  }

  /** The enhanced `<button>`: the first direct child one. */
  private _button(): HTMLButtonElement | null {
    return this.querySelector<HTMLButtonElement>(':scope > button');
  }

  protected override _sync(): void {
    const button = this._button();
    const busy = this.busy;
    if (!button) {
      this._removeReason();
      this._wasBusy = busy;
      return;
    }

    this._syncDisabled(button);
    syncAttr(button, 'aria-busy', busy ? 'true' : null);
    this._syncReason(button);

    if (busy && !this._wasBusy) announce(this.getAttribute('busy-label') || getString('working'));
    this._wasBusy = busy;
  }

  protected override onStringsChange(): void {
    this._sync();
  }

  private _syncDisabled(button: HTMLButtonElement): void {
    const current = button.getAttribute('aria-disabled');
    if (this.unavailable) {
      if (current === 'true') return; // already, ours or the consumer's
      this._ownsDisabled = true;
      syncAttr(button, 'aria-disabled', 'true');
    } else if (this._ownsDisabled) {
      this._ownsDisabled = false;
      if (current === 'true') syncAttr(button, 'aria-disabled', null);
    }
  }

  private _syncReason(button: HTMLButtonElement): void {
    const text = this.disabledReason;
    if (!text) {
      this._removeReason(button);
      return;
    }
    let reason = this._reason;
    if (!reason) {
      reason = doc.createElement('span');
      reason.id = nextId('a11y-button-reason');
      reason.className = 'a11y-button__reason';
      for (const [name, value] of Object.entries(VISUALLY_HIDDEN)) reason.style.setProperty(name, value);
      this._reason = reason;
    }
    if (reason.previousElementSibling !== button) button.after(reason);
    syncText(reason, text);
    syncIdRef(button, 'aria-describedby', reason.id, true);
  }

  private _removeReason(button: HTMLButtonElement | null = null): void {
    const reason = this._reason;
    if (!reason) return;
    if (button) syncIdRef(button, 'aria-describedby', reason.id, false);
    reason.remove();
    this._reason = null;
  }

  private _warnIfUnnamed(): void {
    const button = this._button();
    if (this._warnedUnnamed || !this.isConnected || !button) return;
    const named = ['aria-label', 'aria-labelledby', 'title'].some((name) => button.getAttribute(name)?.trim());
    if (named || button.textContent?.trim()) return;
    this._warnedUnnamed = true;
    console.warn('<a11y-button> wraps a <button> with no accessible name — add an aria-label or visible text content.');
  }
}
