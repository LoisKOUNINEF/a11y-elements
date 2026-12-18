import { isRaw, rawNodes, type Markup } from './host.js';
import { setAttrs, type AttrValue } from './dom-nodes.js';
import { call, doc } from './safe-dom.js';

export { setAttrs, type AttrValue };

/** Content for an element: a string is text, `Markup` is markup (`raw()`, or a host's own type), a `Node` goes in as is. */
export type Content = string | number | Node | Markup;

/** A `h()` child or `appendContent()` item: `null`/`undefined`/`false` add nothing, so `cond && h(…)` works inline. */
export type Child = Content | null | undefined | false;


/**
 * Appends `children` to `parent`, in order. Strings and numbers become text
 * nodes (never parsed), `Markup` is parsed with `parent` as context.
 */
export function appendContent(parent: ParentNode & Node, ...children: Child[]): void {
  for (const child of children) {
    if (child == null || child === false) continue;
    // `call()`: `parent` can be a <form> whose controls shadow `append`.
    if (isRaw(child)) call(parent, 'append', ...rawNodes(child, parent));
    else if (typeof child === 'object' && 'nodeType' in child) call(parent, 'append', child);
    else call(parent, 'append', String(child));
  }
}

/**
 * Creates an element node by node — the safe counterpart of building markup
 * as a string: values are set with `setAttribute()` and inserted as text, so
 * nothing in them is ever parsed as HTML.
 *
 * `` h('button', { type: 'button', class: 'x', disabled: busy }, label) ``
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, AttrValue> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K];
export function h(tag: string, attrs?: Record<string, AttrValue> | null, ...children: Child[]): HTMLElement;
export function h(tag: string, attrs?: Record<string, AttrValue> | null, ...children: Child[]): HTMLElement {
  const el = doc.createElement(tag);
  setAttrs(el, attrs);
  appendContent(el, ...children);
  return el;
}
