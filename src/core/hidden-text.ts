import { nextId } from './ids.js';
import { doc } from './safe-dom.js';

/**
 * Marks the container of hidden texts. A modal layer never makes it `inert`
 * (see `inert-layers.ts`): an `inert` node drops out of the names that
 * reference it.
 */
export const HIDDEN_TEXT_CLASS = 'a11y-hidden-text';

/** Every hidden text's `id` starts with this: no page names its own element so. */
export const HIDDEN_TEXT_ID_PREFIX = 'a11y-hidden-text-';

/** The root's container, found by its class, so every bundle on the page shares it. */
function containerIn(parent: ParentNode): HTMLElement {
  const found = Array.from(parent.children).find((child) => child.classList.contains(HIDDEN_TEXT_CLASS));
  if (found) return found as HTMLElement;
  const container = doc.createElement('div');
  container.className = HIDDEN_TEXT_CLASS;
  container.hidden = true;
  container.style.setProperty('display', 'none', 'important'); // even if the page shows [hidden]
  parent.append(container);
  return container;
}

/**
 * The id of a never-displayed element holding `text`, in the same tree as
 * `node` (the end of `<body>`, or of `node`'s shadow root, since an id can't
 * be referenced across a shadow boundary), for `aria-labelledby` or
 * `aria-describedby`: a hidden element still counts in the name or
 * description of an element that references it. One element per distinct
 * text, shared by every reference and bundle. Nothing is added inside
 * markup a framework renders. Created on demand, so call it again after
 * the page may have removed it. `null` while `node` is not connected.
 */
export function hiddenTextId(node: Node, text: string): string | null {
  if (!node.isConnected) return null;
  const root = node.getRootNode();
  const container = containerIn(root instanceof ShadowRoot ? root : doc.body);
  const existing = Array.from(container.children).find((child) => child.textContent === text);
  if (existing?.id) return existing.id;
  const span = doc.createElement('span');
  span.id = nextId(HIDDEN_TEXT_CLASS); // `${HIDDEN_TEXT_ID_PREFIX}<n>`
  span.textContent = text;
  container.append(span);
  return span.id;
}
