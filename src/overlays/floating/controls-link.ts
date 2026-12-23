/**
 * `<a11y-floating controls>`: a trigger button inside the floating element
 * that opens and closes an overlay elsewhere on the page.
 */
import { nextId } from '../../core/ids.js';

/** The parts of an overlay a trigger drives — typed structurally so this module doesn't import every overlay. */
interface ControllableOverlay extends HTMLElement {
  open: boolean;
  anchorElement?: HTMLElement | null;
}

/**
 * The overlay's own `aria-haspopup` value, its `popupRole` (see the overlay bases); none for other
 * elements. Read from its registered class with the element as `this`: a target written after the
 * trigger isn't upgraded yet when the trigger is wired.
 */
function popupRoleOf(target: HTMLElement): unknown {
  const proto = customElements.get(target.localName)?.prototype as object | undefined;
  return proto && 'popupRole' in proto ? Reflect.get(proto, 'popupRole', target) : null;
}

/** Removes what a trigger or launcher got for the popup it opened. */
export function removePopupAria(el: HTMLElement): void {
  el.removeAttribute('aria-controls');
  el.removeAttribute('aria-haspopup');
  el.removeAttribute('aria-expanded');
}

/**
 * Makes `trigger` toggle `target`'s `open`, with `aria-controls`,
 * `aria-haspopup` and an `aria-expanded` that follows the target. An
 * anchored target without an anchor is anchored to the trigger, so it has a
 * position and its outside-click check ignores the trigger. Returns the
 * function that undoes all of it.
 */
export function linkTrigger(trigger: HTMLElement, overlay: HTMLElement): () => void {
  const target = overlay as ControllableOverlay;
  const tag = target.tagName.toLowerCase();
  const lendsAnchor = 'anchorElement' in target && !target.anchorElement;
  if (lendsAnchor) target.anchorElement = trigger;
  const giveBackAnchor = (): void => {
    if (lendsAnchor) target.anchorElement = null;
  };
  // A dropdown wires its own anchor as a toggling trigger — don't toggle twice.
  if (tag === 'a11y-dropdown' && target.anchorElement === trigger) return giveBackAnchor;

  if (!target.id) target.id = nextId('a11y-floating-target');
  trigger.setAttribute('aria-controls', target.id);
  let linked = true;
  const syncPopupRole = (): void => {
    const popupRole = popupRoleOf(target);
    if (linked && typeof popupRole === 'string') trigger.setAttribute('aria-haspopup', popupRole);
  };
  syncPopupRole();
  // A target whose tag is defined later (a lazy-loaded overlay) gets its role then.
  const name = target.localName;
  if (name.includes('-') && !customElements.get(name)) void customElements.whenDefined(name).then(syncPopupRole);
  const syncExpanded = (): void => trigger.setAttribute('aria-expanded', String(target.hasAttribute('open')));
  syncExpanded();
  const toggle = (): void => {
    target.open = !target.open;
  };
  trigger.addEventListener('click', toggle);
  const observer = new MutationObserver(syncExpanded);
  observer.observe(target, { attributes: true, attributeFilter: ['open'] });

  return () => {
    linked = false;
    observer.disconnect();
    trigger.removeEventListener('click', toggle);
    removePopupAria(trigger);
    giveBackAnchor();
  };
}
