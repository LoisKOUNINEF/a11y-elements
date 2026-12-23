import { A11yElement } from '../../core/a11y-element.js';

/**
 * Content that's present for assistive tech but visually hidden — e.g. extra
 * context for a screen reader that sighted users don't need cluttering the UI.
 *
 * `<a11y-visually-hidden>Opens in a new tab</a11y-visually-hidden>`
 *
 * The element itself is hidden: its content, text or markup, needs no wrapper.
 */
export class VisuallyHiddenElement extends A11yElement {
  protected override onBeforeRender(): void {
    this.classList.add('a11y-visually-hidden');
  }

  // Content is whatever the consumer already put inside the tag: left as is,
  // never re-serialized and re-parsed.
  protected override render(): null {
    return null;
  }
}
