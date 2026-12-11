import { A11yElement } from '../../core/a11y-element.js';
import { doc } from '../../core/safe-dom.js';

/**
 * Makes an otherwise-inert element (e.g. a styled `<div>`/`<span>` that
 * can't be a real `<button>` for some layout reason) behave like one:
 * `role="button"`, keyboard-focusable, and Enter/Space-activatable.
 *
 * Prefer a real `<button>` whenever you can — it gets all of this natively,
 * for free, with none of the edge cases custom interactive elements have to
 * re-implement by hand. This is the escape hatch for when you genuinely
 * can't.
 *
 * ```html
 * <a11y-focusable aria-label="Expand menu">
 *   <svg aria-hidden="true">…</svg> Menu
 * </a11y-focusable>
 * ```
 *
 * Enter/Space triggers a real synthetic `.click()` rather than a bespoke
 * "activate" event/callback — so consumers use the exact same `click`
 * listener (or even an inline `onclick="…"` HTML attribute) regardless of
 * whether the element was activated by mouse or keyboard, matching how a
 * real `<button>` behaves.
 */
export class FocusableElement extends A11yElement {
  static get observedAttributes(): string[] {
    return ['aria-label'];
  }

  private _warnedEmptyLabel = false;

  protected override onBeforeRender(): void {
    this.setAttribute('role', 'button');
    if (!this.hasAttribute('tabindex')) this.setAttribute('tabindex', '0'); // keep a consumer's own (e.g. -1 for roving focus)

    // While the page is still parsing, the content may not be there yet.
    if (doc.readyState === 'loading') this.afterParse(() => this._warnIfUnnamed());
    else this._warnIfUnnamed();
  }

  private _warnIfUnnamed(): void {
    if (this._warnedEmptyLabel || !this.isConnected) return;
    const named = ['aria-label', 'aria-labelledby', 'title'].some((name) => this.getAttribute(name)?.trim());
    if (named || this.textContent?.trim()) return;
    this._warnedEmptyLabel = true;
    console.warn('<a11y-focusable> has no accessible name — add an aria-label or visible text content.');
  }

  // Content is whatever the consumer already put inside the tag: left as is,
  // never re-serialized and re-parsed.
  protected override render(): null {
    return null;
  }

  protected override onAfterRender(): void {
    // Capture phase on the element itself: before any click listener on it, its content or its
    // ancestors' bubbling ones, so a disabled one reacts to the pointer as it does to the keyboard.
    this.listen(
      this,
      'click',
      (e) => {
        if (this.getAttribute('aria-disabled') !== 'true') return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    );
    this.listen(this, 'keydown', (e) => {
      const ke = e as KeyboardEvent;
      if (ke.key !== 'Enter' && ke.key !== ' ') return;
      // Only presses on the element itself: Enter/Space in a nested field or button are theirs.
      if (ke.target !== this || this.getAttribute('aria-disabled') === 'true') return;
      ke.preventDefault();
      this.click();
    });
  }
}
