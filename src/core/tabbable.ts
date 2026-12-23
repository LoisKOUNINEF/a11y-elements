// Internal: not re-exported from `a11y-elements/core`.
import { call, prop } from './safe-dom.js';

/**
 * Everything that can be a Tab stop; `isTabbable()` then drops what's disabled, hidden or has a
 * negative `tabindex`. `[tabindex]` matches a disabled control too, so the `:not(:disabled)` in this
 * list isn't enough on its own.
 */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'details > summary:first-of-type',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]',
].join(', ');

/**
 * Whether a selector-matched element can actually take focus right now:
 * not disabled, not inside a `hidden`/`inert` subtree, and (where the
 * browser supports `checkVisibility()`) actually rendered. A disabled
 * control (even one with a `tabindex`), `display: none`, `visibility:
 * hidden` or a collapsed `<details>` would otherwise become a Tab stop
 * that ignores `focus()`, so Tab would stay put.
 */
export function isTabbable(el: HTMLElement): boolean {
  // A negative tabindex takes even a native control out of the Tab order.
  // Read through `call()`/`prop()`: `el` can be a <form> (e.g. in `raw()` content) whose controls shadow these.
  if (Number(call(el, 'getAttribute', 'tabindex')) < 0) return false;
  // Also a control inside `<fieldset disabled>`, and the fieldset itself: Firefox never focuses it.
  if (call(el, 'matches', ':disabled')) return false;
  if (call(el, 'closest', '[hidden], [inert]')) return false;
  if (typeof prop(el, 'checkVisibility') === 'function') return call(el, 'checkVisibility', { visibilityProperty: true });
  return true;
}

/**
 * Every selector-matched element under `root` in tree order, including those
 * inside open shadow roots (at their host's position) — a trap that drives
 * every Tab press itself would otherwise skip a third-party web component's
 * own controls. Closed shadow roots can't be seen into.
 */
export function queryFocusable(root: ParentNode): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const el of Array.from(call(root, 'querySelectorAll', '*') as NodeListOf<HTMLElement>)) {
    if (call(el, 'matches', FOCUSABLE_SELECTOR)) found.push(el);
    const shadow = prop(el, 'shadowRoot');
    if (shadow) found.push(...queryFocusable(shadow));
  }
  return found;
}

/** The elements under `root` that Tab can reach, in tree order (open shadow roots included). */
export function tabbables(root: ParentNode): HTMLElement[] {
  return queryFocusable(root).filter(isTabbable);
}
