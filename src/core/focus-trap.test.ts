import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FocusTrapHelper, focusReturnTarget, PRESS_MEMORY_MS } from './focus-trap.js';

let container: HTMLElement;
let outside: HTMLButtonElement;

beforeEach(() => {
  outside = document.createElement('button');
  outside.textContent = 'outside';
  document.body.appendChild(outside);

  container = document.createElement('div');
  container.innerHTML = `
    <button id="first">First</button>
    <button id="middle">Middle</button>
    <button id="last">Last</button>
  `;
  document.body.appendChild(container);
});

afterEach(() => {
  document.body.innerHTML = '';
});

function tab(target: HTMLElement, shiftKey = false): void {
  const evt = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true, composed: true }) // composed like a real key press;
  target.dispatchEvent(evt);
}

function escape(target: HTMLElement): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
}

describe('FocusTrapHelper', () => {
  it('still handles Escape after focus falls back to <body> (click on non-focusable content inside)', () => {
    const onDeactivate = vi.fn();
    const trap = new FocusTrapHelper({ container, options: { onDeactivate } });
    trap.activate();
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    escape(document.body);
    expect(onDeactivate).toHaveBeenCalledTimes(1);
    trap.deactivate();
  });

  it('keeps Tab inside the trap after focus falls back to <body>', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    (document.activeElement as HTMLElement).blur();
    tab(document.body);
    expect(document.activeElement).toBe(container.querySelector('#first'));
    trap.deactivate();
  });

  it('ignores key presses from elements outside its container', () => {
    const onDeactivate = vi.fn();
    const trap = new FocusTrapHelper({ container, options: { onDeactivate } });
    trap.activate();
    escape(outside);
    expect(onDeactivate).not.toHaveBeenCalled();
    trap.deactivate();
  });

  it('only the topmost of stacked traps handles a key press', () => {
    const onLower = vi.fn();
    const onUpper = vi.fn();
    const upperContainer = document.createElement('div');
    upperContainer.innerHTML = '<button>Upper</button>';
    document.body.appendChild(upperContainer);
    const lower = new FocusTrapHelper({ container, options: { onDeactivate: onLower } });
    const upper = new FocusTrapHelper({ container: upperContainer, options: { onDeactivate: onUpper } });
    lower.activate();
    upper.activate();

    escape(document.body);
    expect(onUpper).toHaveBeenCalledTimes(1);
    expect(onLower).not.toHaveBeenCalled();

    upper.deactivate();
    escape(document.body);
    expect(onLower).toHaveBeenCalledTimes(1);
    lower.deactivate();
  });

  it('focuses the first focusable element on activate', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    expect(document.activeElement).toBe(container.querySelector('#first'));
  });

  it('falls back to focusing the container itself when nothing inside is focusable', () => {
    const empty = document.createElement('div');
    document.body.appendChild(empty);
    const trap = new FocusTrapHelper({ container: empty });
    trap.activate();
    expect(document.activeElement).toBe(empty);
    expect(empty.getAttribute('tabindex')).toBe('-1');
  });

  it('wraps Tab from the last element back to the first', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const last = container.querySelector<HTMLElement>('#last')!;
    last.focus();
    tab(container);
    expect(document.activeElement).toBe(container.querySelector('#first'));
  });

  it('wraps Shift+Tab from the first element back to the last', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    tab(container, true);
    expect(document.activeElement).toBe(container.querySelector('#last'));
  });

  it('moves focus to the next element when Tab is pressed on a middle element', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const middle = container.querySelector<HTMLElement>('#middle')!;
    middle.focus();
    const evt = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    container.dispatchEvent(evt);
    expect(evt.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(container.querySelector('#last'));
  });

  it('asks for a visible focus ring when Tab moves focus (Safari would otherwise inherit none from a mouse-opened overlay)', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
    tab(container);
    expect(focusSpy).toHaveBeenCalledWith({ focusVisible: true });
    focusSpy.mockRestore();
  });

  it('moves focus to the previous element when Shift+Tab is pressed on a middle element', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const middle = container.querySelector<HTMLElement>('#middle')!;
    middle.focus();
    tab(container, true);
    expect(document.activeElement).toBe(container.querySelector('#first'));
  });

  it('excludes disabled elements from the focusable set', () => {
    container.innerHTML = `
      <button id="first">First</button>
      <button id="disabled-btn" disabled>Disabled</button>
      <button id="last">Last</button>
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    tab(container);
    expect(document.activeElement).toBe(container.querySelector('#last'));
  });

  it('excludes disabled controls that have a tabindex, alone or in a disabled fieldset', () => {
    container.innerHTML = `
      <button id="first">First</button>
      <button disabled tabindex="0">Disabled</button>
      <fieldset disabled tabindex="0"><input tabindex="0" aria-label="Note"></fieldset>
      <div id="custom" role="button" tabindex="0">Not a form control, still a stop</div>
      <button id="last">Last</button>
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    container.querySelector<HTMLElement>('#first')!.focus();
    tab(container);
    expect(document.activeElement).toBe(container.querySelector('#custom'));
    tab(container);
    expect(document.activeElement).toBe(container.querySelector('#last'));
    tab(container, true);
    tab(container, true);
    expect(document.activeElement).toBe(container.querySelector('#first'));
  });

  it('calls onDeactivate on Escape by default', () => {
    const onDeactivate = vi.fn();
    const trap = new FocusTrapHelper({ container, options: { onDeactivate } });
    trap.activate();
    escape(container);
    expect(onDeactivate).toHaveBeenCalledTimes(1);
  });

  it('does not call onDeactivate on Escape when escapeDeactivates is false', () => {
    const onDeactivate = vi.fn();
    const trap = new FocusTrapHelper({ container, options: { onDeactivate, escapeDeactivates: false } });
    trap.activate();
    escape(container);
    expect(onDeactivate).not.toHaveBeenCalled();
  });

  it('restores focus to the previously active element on deactivate by default', () => {
    outside.focus();
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    trap.deactivate();
    expect(document.activeElement).toBe(outside);
  });

  it('does not restore focus when returnFocusOnDeactivate is false', () => {
    outside.focus();
    const trap = new FocusTrapHelper({ container, options: { returnFocusOnDeactivate: false } });
    trap.activate();
    trap.deactivate();
    expect(document.activeElement).not.toBe(outside);
  });

  it('is idempotent: activating twice or deactivating twice is a no-op the second time', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const firstActive = document.activeElement;
    container.querySelector<HTMLElement>('#middle')!.focus();
    trap.activate(); // no-op, must not re-capture focus
    expect(document.activeElement).not.toBe(firstActive);
    trap.deactivate();
    trap.deactivate(); // no-op, must not throw
    expect(trap.getIsActive()).toBe(false);
  });

  it('does not touch `inert` anywhere by default (no hardcoded #app assumption)', () => {
    const appLike = document.createElement('div');
    appLike.id = 'app';
    document.body.appendChild(appLike);
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    // jsdom has no default `inert` reflection (reading an untouched element's
    // `.inert` is `undefined`, not `false`); what matters is the trap never
    // sets it, i.e. it stays falsy either way.
    expect(appLike.inert).toBeFalsy();
    trap.deactivate();
    expect(appLike.inert).toBeFalsy();
  });

  it('marks the configured inertTarget inert while active, via element or selector', () => {
    const shell = document.createElement('div');
    shell.id = 'a11y-shell';
    document.body.appendChild(shell);

    const byElement = new FocusTrapHelper({ container, options: { inertTarget: shell } });
    byElement.activate();
    expect(shell.inert).toBe(true);
    byElement.deactivate();
    expect(shell.inert).toBe(false);

    const bySelector = new FocusTrapHelper({ container, options: { inertTarget: '#a11y-shell' } });
    bySelector.activate();
    expect(shell.inert).toBe(true);
    bySelector.deactivate();
    expect(shell.inert).toBe(false);
  });

  it("leaves an inertTarget inert on deactivate when it already was before", () => {
    const shell = document.createElement('div');
    shell.inert = true; // the app's own
    document.body.appendChild(shell);
    const trap = new FocusTrapHelper({ container, options: { inertTarget: shell } });
    trap.activate();
    trap.deactivate();
    expect(shell.inert).toBe(true);
    shell.remove();
  });

  it('updateFocusableElements re-queries so newly-added children participate in wrapping', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const extra = document.createElement('button');
    extra.id = 'extra';
    container.appendChild(extra);
    trap.updateFocusableElements();
    extra.focus();
    tab(container);
    expect(document.activeElement).toBe(container.querySelector('#first'));
  });
});

describe('FocusTrapHelper — dynamic content', () => {
  it('reaches elements added after activation', () => {
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const added = container.appendChild(document.createElement('button'));
    const last = container.querySelector<HTMLElement>('#last')!;
    last.focus();
    tab(container);
    expect(document.activeElement).toBe(added);
    trap.deactivate();
  });

  it('skips elements inside hidden or inert subtrees', () => {
    container.querySelector('#middle')!.setAttribute('hidden', '');
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    expect(document.activeElement!.id).toBe('first');
    tab(container);
    expect(document.activeElement!.id).toBe('last');
    trap.deactivate();
  });
});

describe('FocusTrapHelper — which elements are Tab stops', () => {
  it('skips native controls with a negative tabindex and includes <summary>, contenteditable and tabindex=0', () => {
    container.innerHTML = `
      <button id="a">A</button>
      <button id="neg" tabindex="-1">Negative</button>
      <a id="neg-link" href="#x" tabindex="-2">Negative link</a>
      <details><summary id="sum">More</summary><p>Body</p></details>
      <div id="edit" contenteditable>Editable</div>
      <div id="off" contenteditable="false">Not editable</div>
      <input id="hidden-input" type="hidden">
      <div id="zero" tabindex="0">Zero</div>
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const order = [document.activeElement!.id];
    for (let i = 0; i < 4; i++) {
      tab(document.activeElement as HTMLElement);
      order.push(document.activeElement!.id);
    }
    expect(order).toEqual(['a', 'sum', 'edit', 'zero', 'a']);
    trap.deactivate();
  });
});

describe('FocusTrapHelper — radio groups are one Tab stop', () => {
  const tabOrder = (presses: number): string[] => {
    const order = [document.activeElement!.id];
    for (let i = 0; i < presses; i++) {
      tab(document.activeElement as HTMLElement);
      order.push(document.activeElement!.id);
    }
    return order;
  };

  it('stops only on the checked radio of a group', () => {
    container.innerHTML = `
      <button id="a">A</button>
      <input id="r1" type="radio" name="theme">
      <input id="r2" type="radio" name="theme" checked>
      <input id="r3" type="radio" name="theme">
      <button id="b">B</button>
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    expect(tabOrder(3)).toEqual(['a', 'r2', 'b', 'a']);
    trap.deactivate();
  });

  it('stops on the first radio when none is checked', () => {
    container.innerHTML = `
      <button id="a">A</button>
      <input id="r1" type="radio" name="theme">
      <input id="r2" type="radio" name="theme">
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    expect(tabOrder(2)).toEqual(['a', 'r1', 'a']);
    trap.deactivate();
  });

  it('skips a disabled or hidden first radio', () => {
    container.innerHTML = `
      <button id="a">A</button>
      <input id="r1" type="radio" name="theme" disabled>
      <div hidden><input id="r2" type="radio" name="theme"></div>
      <input id="r3" type="radio" name="theme">
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    expect(tabOrder(2)).toEqual(['a', 'r3', 'a']);
    trap.deactivate();
  });

  it('gives each group its own stop, and each unnamed radio its own stop', () => {
    container.innerHTML = `
      <input id="s1" type="radio" name="size" checked>
      <input id="s2" type="radio" name="size">
      <input id="c1" type="radio" name="color">
      <input id="c2" type="radio" name="color" checked>
      <input id="u1" type="radio">
      <input id="u2" type="radio">
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    expect(tabOrder(4)).toEqual(['s1', 'c2', 'u1', 'u2', 's1']);
    trap.deactivate();
  });

  it('keeps same-name radios of different forms as separate groups', () => {
    container.innerHTML = `
      <form><input id="f1" type="radio" name="theme" checked></form>
      <form><input id="f2" type="radio" name="theme" checked></form>
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    expect(tabOrder(2)).toEqual(['f1', 'f2', 'f1']);
    trap.deactivate();
  });

  it('moves on from a focused radio that is not its group\'s stop', () => {
    container.innerHTML = `
      <button id="a">A</button>
      <input id="r1" type="radio" name="theme" checked>
      <input id="r2" type="radio" name="theme">
      <button id="b">B</button>
    `;
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    (container.querySelector('#r2') as HTMLElement).focus();
    tab(document.activeElement as HTMLElement);
    expect(document.activeElement!.id).toBe('b');
    trap.deactivate();
  });
});

describe('FocusTrapHelper — open shadow roots', () => {
  it('Tabs into and out of controls inside a web component, in tree order', () => {
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).innerHTML = '<input id="inner-a"><input id="inner-b">';
    container.querySelector('#middle')!.after(host);
    const [innerA, innerB] = [...host.shadowRoot!.querySelectorAll('input')];

    const trap = new FocusTrapHelper({ container });
    trap.activate();
    const middle = container.querySelector<HTMLElement>('#middle')!;
    middle.focus();

    tab(middle);
    expect(host.shadowRoot!.activeElement).toBe(innerA);
    tab(innerA!); // retargeted: the document sees the host
    expect(host.shadowRoot!.activeElement).toBe(innerB);
    tab(innerB!);
    expect(document.activeElement).toBe(container.querySelector('#last'));
    tab(container.querySelector<HTMLElement>('#last')!, true);
    expect(host.shadowRoot!.activeElement).toBe(innerB);
    trap.deactivate();
  });
});

describe('FocusTrapHelper — fallbackFocus', () => {
  it('focuses the fallback when the element to return to has left the document', () => {
    const fallback = document.createElement('h2');
    fallback.tabIndex = -1;
    document.body.appendChild(fallback);
    outside.focus();
    const trap = new FocusTrapHelper({ container, options: { fallbackFocus: () => fallback } });
    trap.activate();
    outside.remove();
    trap.deactivate();
    expect(document.activeElement).toBe(fallback);
    fallback.remove();
  });

  it('ignores the fallback while the element to return to is still there', () => {
    const fallback = document.createElement('button');
    document.body.appendChild(fallback);
    outside.focus();
    const trap = new FocusTrapHelper({ container, options: { fallbackFocus: () => fallback } });
    trap.activate();
    trap.deactivate();
    expect(document.activeElement).toBe(outside);
    fallback.remove();
  });
});

describe('focusReturnTarget — triggers the browser did not focus (Safari)', () => {
  const press = (el: Element): void => void el.dispatchEvent(new Event('pointerdown', { bubbles: true }));

  it('returns the focused element when there is one', () => {
    outside.focus();
    press(container.querySelector('#first')!);
    expect(focusReturnTarget()).toBe(outside);
  });

  it('falls back to the last pressed focusable element (or its focusable ancestor) when focus is on <body>', () => {
    const icon = document.createElement('span');
    outside.appendChild(icon);
    (document.activeElement as HTMLElement | null)?.blur();
    press(icon); // a click on an icon inside the button, which Safari leaves unfocused
    expect(document.activeElement).toBe(document.body);
    expect(focusReturnTarget()).toBe(outside);
  });

  it('forgets the press once focus moved anywhere since: that focus is the newer context', () => {
    const other = document.createElement('input');
    document.body.appendChild(other);
    (document.activeElement as HTMLElement | null)?.blur();
    press(outside);
    other.focus();
    other.blur(); // back on <body>, as after a click on empty page space
    expect(focusReturnTarget()).toBe(document.body);
    other.remove();
  });

  it('forgets a press older than a few seconds, e.g. before a dialog a timer opened', () => {
    vi.useFakeTimers();
    try {
      (document.activeElement as HTMLElement | null)?.blur();
      press(outside);
      vi.advanceTimersByTime(PRESS_MEMORY_MS - 1);
      expect(focusReturnTarget()).toBe(outside);
      vi.advanceTimersByTime(2);
      expect(focusReturnTarget()).toBe(document.body);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores a pressed element that has since been removed', () => {
    (document.activeElement as HTMLElement | null)?.blur();
    press(outside);
    outside.remove();
    expect(focusReturnTarget()).toBe(document.body);
  });

  it('a trap returns focus to a trigger that was pressed but never focused', () => {
    (document.activeElement as HTMLElement | null)?.blur();
    press(outside);
    const trap = new FocusTrapHelper({ container });
    trap.activate();
    trap.deactivate();
    expect(document.activeElement).toBe(outside);
  });
});

describe('FocusTrapHelper — closing a lower trap first', () => {
  it("doesn't pull focus out of the trap still on top, which later returns where the lower one would have", () => {
    const trigger = document.createElement('button');
    const a = document.createElement('div');
    a.innerHTML = '<button id="open-b">Open B</button>';
    const b = document.createElement('div');
    b.innerHTML = '<button id="in-b">In B</button>';
    document.body.append(trigger, a, b);

    trigger.focus();
    const trapA = new FocusTrapHelper({ container: a });
    trapA.activate();
    const trapB = new FocusTrapHelper({ container: b });
    trapB.activate();
    expect(document.activeElement?.id).toBe('in-b');

    trapA.deactivate();
    a.remove();
    expect(document.activeElement?.id).toBe('in-b');

    trapB.deactivate();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('DOM clobbering', () => {
  // Not `getAttribute`: jsdom's own selector engine reads it off the instance (covered in e2e/).
  it.each(['matches', 'closest', 'checkVisibility', 'shadowRoot', 'focus'])(
    'traps focus around a focusable <form> whose control is named "%s"',
    (name) => {
      // jsdom doesn't implement [LegacyOverrideBuiltIns]: emulate the named control on the instance.
      const form = document.createElement('form');
      form.tabIndex = 0;
      const input = document.createElement('input');
      form.append(input);
      container.querySelector('#middle')!.before(form);
      Object.defineProperty(form, name, { value: input, configurable: true });

      const trap = new FocusTrapHelper({ container });
      expect(() => trap.activate()).not.toThrow();
      expect(document.activeElement?.id).toBe('first');
      container.querySelector<HTMLElement>('#last')!.focus();
      tab(container.querySelector('#last')!);
      expect(document.activeElement?.id).toBe('first');
      trap.deactivate();
    },
  );

  it('traps focus in a container that is a <form> with a control named "contains"', () => {
    const form = document.createElement('form');
    form.innerHTML = '<button id="a">A</button><button id="b">B</button>';
    document.body.append(form);
    Object.defineProperty(form, 'contains', { value: form.querySelector('#a'), configurable: true });

    const trap = new FocusTrapHelper({ container: form });
    trap.activate();
    form.querySelector<HTMLElement>('#b')!.focus();
    tab(form.querySelector('#b')!);
    expect(document.activeElement?.id).toBe('a');
    trap.deactivate();
  });
});
