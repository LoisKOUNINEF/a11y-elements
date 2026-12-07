import { A11yElement } from '../../core/a11y-element.js';
import { setLiveText, type Politeness } from '../../core/announce.js';
import { syncAttr } from '../../core/dom-sync.js';

/**
 * A live region you place yourself, for status text that stays on screen
 * (e.g. "4 matches"): `role="status"` (or `role="alert"` with
 * `politeness="assertive"`), `aria-live` and `aria-atomic`.
 *
 * Put it in the page empty, before its first message: a region added
 * together with its text isn't read. Then call `announce(text)`, which
 * empties it and fills it a moment later, so the same message twice is read
 * twice. Text you set yourself is read too, except an identical repeat.
 * `visually-hidden` keeps it off screen. For page-wide messages with no
 * place on screen, use the `announce()` function instead.
 *
 * ```html
 * <a11y-live-region></a11y-live-region>
 * <script type="module">document.querySelector('a11y-live-region').announce('4 matches');</script>
 * ```
 */
export class LiveRegionElement extends A11yElement {
  static get observedAttributes(): string[] {
    return ['politeness'];
  }

  get politeness(): Politeness {
    return this.getAttribute('politeness') === 'assertive' ? 'assertive' : 'polite';
  }

  set politeness(value: Politeness) {
    this.setAttribute('politeness', value);
  }

  /** Shows `text` and has it read, even when it's the same as the current text. An empty string clears it silently. */
  announce(text: string): void {
    setLiveText(this, text);
  }

  protected override onBeforeRender(): void {
    const assertive = this.politeness === 'assertive';
    syncAttr(this, 'role', assertive ? 'alert' : 'status');
    syncAttr(this, 'aria-live', this.politeness);
    syncAttr(this, 'aria-atomic', 'true');
  }

  // The text is the consumer's own (or what announce() set): left as is.
  protected override render(): null {
    return null;
  }
}
