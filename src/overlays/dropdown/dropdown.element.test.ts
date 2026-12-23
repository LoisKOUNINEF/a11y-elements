import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import './define.js';

let anchor: HTMLButtonElement;

beforeEach(() => {
  anchor = document.createElement('button');
  anchor.id = 'trigger';
  document.body.appendChild(anchor);
});

afterEach(() => {
  document.body.innerHTML = '';
});

function mount(): HTMLElement & { open: boolean } {
  const el = document.createElement('a11y-dropdown') as HTMLElement & { open: boolean };
  el.setAttribute('anchor', 'trigger');
  el.innerHTML = `
    <div role="menuitem">Edit</div>
    <div role="menuitem">Delete</div>
  `;
  document.body.appendChild(el);
  return el;
}

describe('a11y-dropdown', () => {
  it('opens anchored to the given element with dropdown chrome', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector('.a11y-dropdown-wrapper')!;
    expect(wrapper).not.toBeNull();
    expect(wrapper.getAttribute('role')).toBe('menu');
  });

  it('inherits full menu keyboard behavior from A11yMenuOverlayElement', () => {
    const el = mount();
    el.open = true;
    const [edit, del] = [...el.querySelectorAll('[role="menuitem"]')] as HTMLElement[];
    expect(document.activeElement).toBe(edit);

    document.querySelector('.a11y-dropdown-wrapper')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(del);
  });
});

describe('a11y-dropdown — trigger wiring', () => {
  it('sets aria-haspopup/aria-controls on the anchor and keeps aria-expanded in sync', () => {
    const el = mount() as HTMLElement & { open: boolean };
    expect(anchor.getAttribute('aria-haspopup')).toBe('menu');
    expect(anchor.getAttribute('aria-controls')).toBe(el.id);
    expect(anchor.getAttribute('aria-expanded')).toBe('false');
    el.open = true;
    expect(anchor.getAttribute('aria-expanded')).toBe('true');
    el.open = false;
    expect(anchor.getAttribute('aria-expanded')).toBe('false');
  });

  it('toggles open on anchor click', () => {
    const el = mount();
    anchor.click();
    expect(el.open).toBe(true);
    anchor.click();
    expect(el.open).toBe(false);
  });

  it('labels the menu with the anchor', () => {
    const el = mount();
    el.open = true;
    expect(document.querySelector('.a11y-dropdown-wrapper')!.getAttribute('aria-labelledby')).toBe('trigger');
  });

  it('returns focus to the trigger when closed with Escape or by activating an item', () => {
    const el = mount();
    anchor.focus();
    anchor.click();
    expect(document.activeElement).not.toBe(anchor);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.open).toBe(false);
    expect(document.activeElement).toBe(anchor);

    anchor.click();
    (el.querySelector('[role="menuitem"]') as HTMLElement).click();
    expect(el.open).toBe(false);
    expect(document.activeElement).toBe(anchor);
  });

  it('cleans its ARIA off the anchor when removed', () => {
    const el = mount();
    el.remove();
    expect(anchor.hasAttribute('aria-haspopup')).toBe(false);
    expect(anchor.hasAttribute('aria-expanded')).toBe(false);
  });
});

describe('a11y-dropdown close reason', () => {
  function closeReason(el: HTMLElement, act: () => void): string | undefined {
    let reason: string | undefined;
    el.addEventListener('a11y-overlay-close', (e) => (reason = (e as CustomEvent).detail.reason), { once: true });
    act();
    return reason;
  }

  it('reports item when a menu item is activated', () => {
    const el = mount();
    el.open = true;
    expect(closeReason(el, () => el.querySelector<HTMLElement>('[role="menuitem"]')!.click())).toBe('item');
  });

  it('reports escape', () => {
    const el = mount();
    el.open = true;
    const act = (): boolean =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closeReason(el, act)).toBe('escape');
  });

  it('reports outside-click', async () => {
    const el = mount();
    el.open = true;
    await new Promise((resolve) => setTimeout(resolve, 0)); // the outside-click listener is deferred
    const outside = document.createElement('p');
    document.body.appendChild(outside);
    expect(closeReason(el, () => outside.click())).toBe('outside-click');
  });
});

describe('a11y-dropdown — clicking the trigger of an open menu', () => {
  /** A mouse click as Chrome delivers it: press, focus moves to the button, click. */
  function pressAndClick(button: HTMLElement): void {
    button.dispatchEvent(new Event('pointerdown', { bubbles: true })); // jsdom has no PointerEvent
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); // a real click counts 1+
  }

  it("a press dragged off the trigger (no click) doesn't swallow the next keyboard toggle", () => {
    const el = mount();
    el.open = true;
    anchor.dispatchEvent(new Event('pointerdown', { bubbles: true })); // pressed while open…
    el.open = false; // …focus-out closed it, then the pointer left: no click
    anchor.click(); // later: Enter on the trigger
    expect(el.open).toBe(true);
  });

  it('pointercancel forgets the press', () => {
    const el = mount();
    el.open = true;
    anchor.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    anchor.dispatchEvent(new Event('pointercancel', { bubbles: true }));
    el.open = false;
    anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(el.open).toBe(true);
  });

  it('closes it, even when pressing focused the trigger first', () => {
    const el = mount();
    pressAndClick(anchor);
    expect(el.open).toBe(true);
    pressAndClick(anchor);
    expect(el.open).toBe(false);
  });

  it('still toggles from a click with no press (keyboard activation)', () => {
    const el = mount();
    anchor.click();
    expect(el.open).toBe(true);
    anchor.click();
    expect(el.open).toBe(false);
  });
});

describe('a11y-dropdown — trigger replaced', () => {
  it('moves its ARIA and click handling to a trigger replaced by a new element with the same id', async () => {
    const el = mount();
    const next = document.createElement('button');
    next.id = 'trigger';
    anchor.replaceWith(next);
    await Promise.resolve();
    expect(next.getAttribute('aria-haspopup')).toBe('menu');
    expect(next.getAttribute('aria-controls')).toBe(el.id);
    expect(next.getAttribute('aria-expanded')).toBe('false');
    expect(anchor.hasAttribute('aria-haspopup')).toBe(false);
    next.click();
    expect(el.open).toBe(true);
    expect(next.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('a11y-dropdown — arrow keys on the trigger', () => {
  function press(k: string): KeyboardEvent {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    anchor.dispatchEvent(e);
    return e;
  }

  it('ArrowDown opens the menu with focus on the first item', () => {
    const el = mount();
    anchor.focus();
    const e = press('ArrowDown');
    expect(e.defaultPrevented).toBe(true);
    expect(el.open).toBe(true);
    expect(document.activeElement!.textContent).toBe('Edit');
  });

  it('ArrowUp opens the menu with focus on the last item', () => {
    const el = mount();
    anchor.focus();
    press('ArrowUp');
    expect(el.open).toBe(true);
    expect(document.activeElement!.textContent).toBe('Delete');
  });

  it('ArrowUp opens on the last available item, past an aria-disabled or natively disabled last one', () => {
    const el = mount();
    el.lastElementChild!.setAttribute('aria-disabled', 'true');
    anchor.focus();
    press('ArrowUp');
    expect(document.activeElement!.textContent).toBe('Edit');
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    expect(document.activeElement!.textContent).toBe('Delete'); // still reachable once open
    el.open = false;
    el.lastElementChild!.outerHTML = '<button role="menuitem" disabled>Delete</button>';
    anchor.focus();
    press('ArrowUp');
    expect(document.activeElement!.textContent).toBe('Edit');
  });

  it('a later open by click focuses the first item again', () => {
    const el = mount();
    press('ArrowUp');
    el.open = false;
    anchor.click();
    expect(document.activeElement!.textContent).toBe('Edit');
  });

  it('leaves other keys and modified arrows alone, and stops listening once unbound', () => {
    const el = mount();
    expect(press('ArrowLeft').defaultPrevented).toBe(false);
    const alt = new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true, cancelable: true });
    anchor.dispatchEvent(alt);
    expect(el.open).toBe(false);
    el.remove();
    press('ArrowDown');
    expect(el.open).toBe(false);
  });
});
