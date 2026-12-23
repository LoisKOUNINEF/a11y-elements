import { afterEach, describe, expect, it } from 'vitest';
import { linkTrigger } from './controls-link.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function overlay(tag: string, props: Record<string, unknown> = {}): HTMLElement & { open: boolean; anchorElement?: HTMLElement | null } {
  const el = Object.assign(document.createElement(tag), { open: false }, props) as HTMLElement & { open: boolean; anchorElement?: HTMLElement | null };
  document.body.append(el);
  return el;
}

describe('linkTrigger', () => {
  it('wires ARIA and the toggle, follows `open`, and undoes it all', async () => {
    const trigger = document.body.appendChild(document.createElement('button'));
    // Any overlay declaring its role, a consumer's own included; read from its class, upgraded or not.
    if (!customElements.get('my-dialog')) customElements.define('my-dialog', class extends HTMLElement { get popupRole() { return 'dialog'; } });
    const target = overlay('my-dialog');
    const unlink = linkTrigger(trigger, target);
    expect(trigger.getAttribute('aria-controls')).toBe(target.id);
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click();
    expect(target.open).toBe(true);
    target.setAttribute('open', '');
    await Promise.resolve();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    unlink();
    expect(['aria-controls', 'aria-haspopup', 'aria-expanded'].map((a) => trigger.hasAttribute(a))).toEqual([false, false, false]);
    trigger.click();
    expect(target.open).toBe(true); // no longer toggles
  });

  it('reads the role of a target not upgraded yet from its registered class', () => {
    const lazy = document.createElement('later-panel'); // detached: defining its tag doesn't upgrade it
    customElements.define('later-panel', class extends HTMLElement { get popupRole() { return this.hasAttribute('menu') ? 'menu' : 'dialog'; } });
    expect('popupRole' in lazy).toBe(false);
    lazy.setAttribute('menu', '');
    const trigger = document.body.appendChild(document.createElement('button'));
    linkTrigger(trigger, lazy);
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu'); // the getter ran with `lazy` as `this`
  });

  it('sets aria-haspopup once the tag of the target is defined, when that comes after the link', async () => {
    const lazy = document.body.appendChild(document.createElement('lazy-dialog'));
    const trigger = document.body.appendChild(document.createElement('button'));
    linkTrigger(trigger, lazy);
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
    customElements.define('lazy-dialog', class extends HTMLElement { get popupRole() { return 'dialog'; } });
    await Promise.resolve();
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('does not set aria-haspopup when the tag is defined after unlinking', async () => {
    const lazy = document.body.appendChild(document.createElement('lazy-gone'));
    const trigger = document.body.appendChild(document.createElement('button'));
    linkTrigger(trigger, lazy)();
    customElements.define('lazy-gone', class extends HTMLElement { get popupRole() { return 'dialog'; } });
    await Promise.resolve();
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
  });

  it('sets no aria-haspopup for an element that declares no popup role', () => {
    const trigger = document.body.appendChild(document.createElement('button'));
    linkTrigger(trigger, overlay('my-panel'));
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
    expect(trigger.getAttribute('aria-controls')).toBeTruthy();
  });

  it('lends the trigger as anchor to an anchored target without one, and takes it back', () => {
    const trigger = document.body.appendChild(document.createElement('button'));
    const target = overlay('a11y-popover', { anchorElement: null });
    const unlink = linkTrigger(trigger, target);
    expect(target.anchorElement).toBe(trigger);
    unlink();
    expect(target.anchorElement).toBeNull();
  });

  it('leaves a dropdown anchored to the trigger to its own toggle', () => {
    const trigger = document.body.appendChild(document.createElement('button'));
    const target = overlay('a11y-dropdown', { anchorElement: null });
    const unlink = linkTrigger(trigger, target);
    expect(trigger.hasAttribute('aria-controls')).toBe(false);
    trigger.click();
    expect(target.open).toBe(false);
    unlink();
    expect(target.anchorElement).toBeNull();
  });
});
