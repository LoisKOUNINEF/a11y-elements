/**
 * Parts the wrapper elements build around the consumer's markup: the `<label>` of a single control
 * (checkbox, switch, select), the `<fieldset>`/`<legend>` of an option group, and the host
 * `aria-label` they pass on. Every write is guarded (`dom-sync`): these run inside the wrapper's
 * `MutationObserver` callback.
 */
import { syncAttr, syncClass, syncText } from './dom-sync.js';
import { doc } from './safe-dom.js';

/** Marks markup this library generated, so the consumer's own parts of the same class are left alone. */
export const GENERATED_ATTR = 'data-a11y-generated';

/**
 * The `<label>` around `control`, given the `block` class. The consumer's own `<label>` inside the
 * host is used as is (rich label content: links, markup), never wrapped in a second one, since
 * nested labels are invalid HTML. Otherwise one is generated around the control.
 */
export function ensureControlLabel(host: HTMLElement, control: HTMLElement, block: string): HTMLLabelElement {
  const existing = control.closest('label');
  if (existing && host.contains(existing)) {
    syncClass(existing, block, true);
    return existing;
  }
  const label = doc.createElement('label');
  label.className = block;
  control.replaceWith(label);
  label.appendChild(control);
  return label;
}

/**
 * The visible text from the host's `label` attribute, in a generated `<span class="{block}__label">`
 * placed before or after the control. `text` empty removes it; a span of the same class the consumer
 * wrote is never touched.
 */
export function syncLabelText(label: HTMLLabelElement, block: string, text: string | null | undefined, where: 'before' | 'after'): void {
  let span = label.querySelector<HTMLElement>(`.${block}__label[${GENERATED_ATTR}]`);
  if (!text) {
    span?.remove();
    return;
  }
  if (!span) {
    span = doc.createElement('span');
    span.className = `${block}__label`;
    span.setAttribute(GENERATED_ATTR, '');
    if (where === 'before') label.prepend(span);
    else label.appendChild(span);
  }
  syncText(span, text);
}

/**
 * The group's `<fieldset class="{block}">`, holding every child of the host, including ones added later.
 * Parts are looked up among direct children only (`:scope >`), here and in `syncLegend()`: a group
 * nested inside has its own.
 */
export function ensureFieldset(host: HTMLElement, block: string): HTMLFieldSetElement {
  const existing = host.querySelector<HTMLFieldSetElement>(`:scope > fieldset.${block}`);
  if (existing) {
    // Options appended to the host after the first sync (e.g. loaded later) belong in it too.
    for (const node of Array.from(host.childNodes)) if (node !== existing) existing.appendChild(node);
    return existing;
  }
  const fieldset = doc.createElement('fieldset');
  fieldset.className = block;
  while (host.firstChild) fieldset.appendChild(host.firstChild);
  host.appendChild(fieldset);
  return fieldset;
}

/** Names the fieldset: a `<legend>` when there's legend text, else `aria-label` (a legend names it natively). */
export function syncLegend(fieldset: HTMLFieldSetElement, block: string, legendText: string | null | undefined, ariaLabel: string | null): void {
  let legend = fieldset.querySelector<HTMLLegendElement>(`:scope > .${block}__legend`);
  if (legendText) {
    if (!legend) {
      legend = doc.createElement('legend');
      legend.className = `${block}__legend`;
      fieldset.prepend(legend);
    }
    syncText(legend, legendText);
    syncAttr(fieldset, 'aria-label', null);
  } else {
    legend?.remove();
    syncAttr(fieldset, 'aria-label', ariaLabel);
  }
}

/**
 * Takes the host's `aria-label` off it, for an inner element to carry: a host without a role may not
 * be named (ARIA prohibits it on generic elements; checkers flag it, and it could be read twice).
 * Returns the label to use: the one just taken, else `kept`, the one taken before. Setting it again
 * replaces it; setting it to `""` clears it.
 */
export function takeHostLabel(host: HTMLElement, kept: string | null): string | null {
  const value = host.getAttribute('aria-label');
  if (value === null) return kept;
  host.removeAttribute('aria-label');
  return value.trim() || null;
}
