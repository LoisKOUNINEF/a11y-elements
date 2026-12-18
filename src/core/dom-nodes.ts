import { call, doc } from './safe-dom.js';

/**
 * Element building without markup: `h()`'s attribute half, and `el()` for children that are only
 * text and nodes. Internal (not in `a11y-elements/core`). Its own module so elements that never
 * insert markup don't bundle the sanitizer `h()` reaches through `host.js`.
 */

/** An attribute value: `true` sets it bare (`disabled`), `null`/`undefined`/`false` leave it out, anything else is stringified. */
export type AttrValue = string | number | boolean | null | undefined;

/** An `el()` child: text or a node; `null`/`undefined`/`false` add nothing. Never markup. */
export type TextChild = string | number | Node | null | undefined | false;

/** Sets each attribute of `attrs` on `el` — `true` bare — and removes those that are `null`/`undefined`/`false`. */
export function setAttrs(el: Element, attrs?: Record<string, AttrValue> | null): void {
  if (!attrs) return;
  for (const [name, value] of Object.entries(attrs)) {
    if (value == null || value === false) el.removeAttribute(name);
    else el.setAttribute(name, value === true ? '' : String(value));
  }
}

/** `h()` for text and nodes only: strings and numbers go in as text nodes, never parsed. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, AttrValue> | null,
  ...children: TextChild[]
): HTMLElementTagNameMap[K];
export function el(tag: string, attrs?: Record<string, AttrValue> | null, ...children: TextChild[]): HTMLElement;
export function el(tag: string, attrs?: Record<string, AttrValue> | null, ...children: TextChild[]): HTMLElement {
  const node = doc.createElement(tag);
  setAttrs(node, attrs);
  for (const child of children) {
    if (child == null || child === false) continue;
    // `call()`: like `appendContent()`, in case `node` is a <form>.
    call(node, 'append', typeof child === 'object' ? child : String(child));
  }
  return node;
}
