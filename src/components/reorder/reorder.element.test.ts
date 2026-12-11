import { afterEach, describe, expect, it, vi } from 'vitest';
import './define.js';
import { resetStrings, setStrings } from '../../core/strings.js';
import type { ReorderElement } from './reorder.element.js';

afterEach(() => {
  document.body.innerHTML = '';
  resetStrings();
  vi.useRealTimers();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const row = (key: string, name: string, extra = '') =>
  `<li data-reorder-item="${key}"><button data-reorder-handle></button><span data-reorder-label>${name}</span>` +
  `<button data-reorder-move="up">↑</button><button data-reorder-move="down">↓</button>${extra}</li>`;

const MARKUP = `<ul>${row('milk', 'Milk')}${row('eggs', 'Eggs')}${row('bread', 'Bread')}</ul>`;

function mount(innerHtml = MARKUP, attrs: Record<string, string> = { label: 'Shopping list' }): ReorderElement {
  const el = document.createElement('a11y-reorder') as ReorderElement;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.innerHTML = innerHtml;
  document.body.append(el);
  return el;
}

const item = (el: Element, key: string) => el.querySelector<HTMLElement>(`[data-reorder-item="${key}"]`)!;
const handle = (el: Element, key: string) => item(el, key).querySelector<HTMLElement>('[data-reorder-handle]')!;
const move = (el: Element, key: string, which: string) => item(el, key).querySelector<HTMLElement>(`[data-reorder-move="${which}"]`)!;

describe('a11y-reorder: markup', () => {
  it('names the list, and makes each handle a described toggle button named after its item', () => {
    const el = mount();
    const list = el.querySelector('ul')!;
    expect(list.getAttribute('aria-label')).toBe('Shopping list');
    expect(list.hasAttribute('role')).toBe(false); // a <ul> is a list already
    const h = handle(el, 'eggs');
    expect(h.getAttribute('type')).toBe('button');
    expect(h.getAttribute('aria-label')).toBe('Reorder Eggs');
    expect(h.getAttribute('aria-pressed')).toBe('false');
    const help = document.getElementById(h.getAttribute('aria-describedby')!)!;
    expect(help.textContent).toMatch(/Press Space to pick up/);
    expect(help.style.getPropertyValue('clip-path')).toBe('inset(50%)');
    expect(el.querySelectorAll('.a11y-reorder__instructions')).toHaveLength(1);
  });

  it('labels the move buttons and marks those at the ends aria-disabled (not disabled, which would drop focus)', () => {
    const el = mount();
    expect(move(el, 'eggs', 'up').getAttribute('aria-label')).toBe('Move Eggs up');
    expect(move(el, 'eggs', 'down').getAttribute('aria-label')).toBe('Move Eggs down');
    expect(move(el, 'milk', 'up').getAttribute('aria-disabled')).toBe('true');
    expect(move(el, 'milk', 'down').hasAttribute('aria-disabled')).toBe(false);
    expect(move(el, 'bread', 'down').getAttribute('aria-disabled')).toBe('true');
    expect(move(el, 'milk', 'up').hasAttribute('disabled')).toBe(false);
  });

  it('updates the ends when the consumer renders a new order', async () => {
    const el = mount();
    const list = el.querySelector('ul')!;
    list.prepend(item(el, 'bread'));
    await flush();
    expect(move(el, 'bread', 'up').getAttribute('aria-disabled')).toBe('true');
    expect(move(el, 'milk', 'up').hasAttribute('aria-disabled')).toBe(false);
    expect(el.order).toEqual(['bread', 'milk', 'eggs']);
  });

  it("keeps the consumer's own labels and descriptions", () => {
    const el = mount(
      `<ul aria-label="Mine">${row('milk', 'Milk')}</ul>`.replace(
        '<button data-reorder-handle>',
        '<button data-reorder-handle aria-label="Drag milk" aria-describedby="tip">',
      ) + '<p id="tip">Tip</p>',
    );
    expect(el.querySelector('ul')!.getAttribute('aria-label')).toBe('Mine');
    const h = handle(el, 'milk');
    expect(h.getAttribute('aria-label')).toBe('Drag milk');
    expect(h.getAttribute('aria-describedby')!.split(' ')[0]).toBe('tip');
    expect(h.getAttribute('aria-describedby')!.split(' ')).toHaveLength(2);
  });

  it('makes a non-button handle a button, and a non-list container a list', () => {
    const el = mount(`<div><div data-reorder-item="a"><span data-reorder-handle></span>A</div><div data-reorder-item="b"><span data-reorder-handle></span>B</div></div>`);
    expect(el.querySelector('div')!.getAttribute('role')).toBe('list');
    expect(item(el, 'a').getAttribute('role')).toBe('listitem');
    expect(handle(el, 'a').getAttribute('role')).toBe('button');
    expect(handle(el, 'a').getAttribute('tabindex')).toBe('0');
    expect(handle(el, 'a').getAttribute('aria-label')).toBe('Reorder A'); // no data-reorder-label: the item's text
  });

  it('relabels on setStrings()', () => {
    const el = mount();
    setStrings({ reorderItem: 'Déplacer {name}', reorderMoveUp: 'Monter {name}' });
    expect(handle(el, 'milk').getAttribute('aria-label')).toBe('Déplacer Milk');
    expect(move(el, 'eggs', 'up').getAttribute('aria-label')).toBe('Monter Eggs');
  });

  it('removes its list label with the label attribute', async () => {
    const el = mount();
    el.removeAttribute('label');
    await flush();
    expect(el.querySelector('ul')!.hasAttribute('aria-label')).toBe(false);
  });

  it('leaves the items of a nested a11y-reorder to it', () => {
    const el = mount(`<ul>${row('outer', 'Outer', `<a11y-reorder><ul>${row('inner', 'Inner')}</ul></a11y-reorder>`)}</ul>`);
    expect(el.order).toEqual(['outer']);
    const inner = el.querySelector('a11y-reorder') as ReorderElement;
    expect(inner.order).toEqual(['inner']);
    // The inner list's only item is at both ends of the inner list, not of the outer one.
    expect(move(el, 'inner', 'up').getAttribute('aria-disabled')).toBe('true');
    expect(el.querySelectorAll(':scope > .a11y-reorder__instructions')).toHaveLength(1);
  });

  it('settles after its own writes (no observer loop)', async () => {
    const el = mount();
    let records = 0;
    const observer = new MutationObserver((list) => (records += list.length));
    observer.observe(el, { subtree: true, attributes: true, childList: true });
    el.querySelector('ul')!.insertAdjacentHTML('beforeend', row('jam', 'Jam'));
    await flush();
    records = 0;
    await flush();
    await flush();
    observer.disconnect();
    expect(records).toBe(0);
    expect(handle(el, 'jam').getAttribute('aria-label')).toBe('Reorder Jam');
    expect(move(el, 'bread', 'down').hasAttribute('aria-disabled')).toBe(false);
  });
});

const press = (target: Element, key: string) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

/** Every a11y-reorder-* event, as "type key from→to order" (and "changed" or "kept" for an end). */
function record(el: Element): string[] {
  const log: string[] = [];
  for (const type of ['start', 'move', 'cancel', 'change', 'end']) {
    el.addEventListener(`a11y-reorder-${type}`, (e) => {
      const d = (e as CustomEvent).detail;
      const changed = type === 'end' ? (d.changed ? ' changed' : ' kept') : '';
      log.push(`${type} ${d.key} ${d.from}→${d.to} ${d.order.join(',')}${changed}${d.item === item(el, d.key) ? '' : ' (wrong item)'}`);
    });
  }
  return log;
}

/** The text of announce()'s polite region, once its delay is over. */
function announced(): string {
  vi.advanceTimersByTime(100);
  return (document.querySelector('.a11y-live-announcer[role="status"]')?.textContent ?? '').replace(/ /g, '');
}

describe('a11y-reorder: keyboard', () => {
  it('a click picks up; arrows, Home and End move; a second click drops, firing the events in order', () => {
    const el = mount();
    const log = record(el);
    const h = handle(el, 'milk');
    h.focus();
    h.click();
    expect(h.getAttribute('aria-pressed')).toBe('true');
    expect(item(el, 'milk').classList.contains('a11y-reorder-grabbed')).toBe(true);
    press(h, 'ArrowDown');
    press(h, 'End');
    press(h, 'ArrowDown'); // already last: nothing
    press(h, 'Home');
    press(h, 'ArrowDown');
    h.click();
    expect(log).toEqual([
      'start milk 0→0 milk,eggs,bread',
      'move milk 0→1 eggs,milk,bread',
      'move milk 0→2 eggs,bread,milk',
      'move milk 0→0 milk,eggs,bread',
      'move milk 0→1 eggs,milk,bread',
      'change milk 0→1 eggs,milk,bread',
      'end milk 0→1 eggs,milk,bread changed',
    ]);
    expect(h.getAttribute('aria-pressed')).toBe('false');
    expect(el.order).toEqual(['milk', 'eggs', 'bread']); // the DOM is the consumer's to change
  });

  it('Escape cancels with the original order, and is kept from a surrounding modal', () => {
    const el = mount();
    const log = record(el);
    const h = handle(el, 'eggs');
    h.click();
    press(h, 'ArrowUp');
    let reachedDocument = false;
    document.addEventListener('keydown', () => (reachedDocument = true), { once: true });
    press(h, 'Escape');
    expect(reachedDocument).toBe(false);
    expect(log.slice(-2)).toEqual(['cancel eggs 1→1 milk,eggs,bread', 'end eggs 1→1 milk,eggs,bread kept']);
    expect(h.getAttribute('aria-pressed')).toBe('false');
  });

  it("drops where it is on a Tab away, and fires no change when nothing moved", () => {
    const el = mount();
    document.body.insertAdjacentHTML('beforeend', '<input id="after">');
    const log = record(el);
    const h = handle(el, 'bread');
    h.focus();
    h.click();
    document.getElementById('after')!.focus();
    expect(h.getAttribute('aria-pressed')).toBe('false');
    expect(log).toEqual(['start bread 2→2 milk,eggs,bread', 'end bread 2→2 milk,eggs,bread kept']);
  });

  it('arrows do nothing until an item is picked up, and only on its own handle', () => {
    const el = mount();
    const log = record(el);
    press(handle(el, 'milk'), 'ArrowDown');
    handle(el, 'milk').click();
    press(handle(el, 'eggs'), 'ArrowDown');
    expect(log).toEqual(['start milk 0→0 milk,eggs,bread']);
  });

  it('a non-button handle picks up and drops with Space and Enter', () => {
    const el = mount(`<ul><li data-reorder-item="a"><span data-reorder-handle></span>A</li><li data-reorder-item="b"><span data-reorder-handle></span>B</li></ul>`);
    const log = record(el);
    const h = handle(el, 'a');
    press(h, ' ');
    press(h, 'ArrowDown');
    press(h, 'Enter');
    expect(log).toEqual(['start a 0→0 a,b', 'move a 0→1 b,a', 'change a 0→1 b,a', 'end a 0→1 b,a changed']);
  });

  it('announces each step through announce()', () => {
    vi.useFakeTimers();
    const el = mount();
    const h = handle(el, 'milk');
    h.click();
    expect(announced()).toBe('Milk picked up. Position 1 of 3.');
    press(h, 'ArrowDown');
    expect(announced()).toBe('Moved to position 2 of 3.');
    h.click();
    expect(announced()).toBe('Milk dropped at position 2 of 3.');
    h.click();
    announced();
    press(h, 'Escape');
    expect(announced()).toBe('Reorder cancelled. Milk back at position 1 of 3.');
  });
});

const NAMES: Record<string, string> = { milk: 'Milk', eggs: 'Eggs', bread: 'Bread' };

/** Re-renders the list like a framework would: every row replaced by a new node, in `order`. */
function rerenderOnEvents(el: Element): void {
  const render = (e: Event) => {
    el.querySelector('ul')!.innerHTML = (e as CustomEvent).detail.order.map((key: string) => row(key, NAMES[key]!)).join('');
  };
  for (const type of ['move', 'cancel', 'change']) el.addEventListener(`a11y-reorder-${type}`, render);
}

describe('a11y-reorder: consumer re-renders', () => {
  it('keeps focus and the picked-up state on the item through re-renders that replace its nodes', async () => {
    const el = mount();
    const log = record(el); // before the re-render: detail.item is the node the event was fired with
    rerenderOnEvents(el);
    handle(el, 'milk').focus();
    handle(el, 'milk').click();
    press(handle(el, 'milk'), 'ArrowDown');
    await flush();
    expect(el.order).toEqual(['eggs', 'milk', 'bread']);
    expect(document.activeElement).toBe(handle(el, 'milk')); // the new node
    expect(handle(el, 'milk').getAttribute('aria-pressed')).toBe('true');
    press(document.activeElement!, 'ArrowDown');
    await flush();
    expect(el.order).toEqual(['eggs', 'bread', 'milk']);
    expect(document.activeElement).toBe(handle(el, 'milk'));
    (document.activeElement as HTMLElement).click();
    await flush();
    expect(log.slice(-2)).toEqual(['change milk 0→2 eggs,bread,milk', 'end milk 0→2 eggs,bread,milk changed']);
    expect(handle(el, 'milk').getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(handle(el, 'milk'));
  });

  it('tabbing from a picked-up handle to a move button drops the item, and focus lands on the re-rendered button', async () => {
    const el = mount();
    rerenderOnEvents(el);
    const h = handle(el, 'milk');
    h.focus();
    h.click();
    press(h, 'ArrowDown');
    await flush();
    move(el, 'milk', 'up').focus(); // the drop re-renders it before it gets focus
    await flush();
    expect(el.order).toEqual(['eggs', 'milk', 'bread']);
    expect(document.activeElement).toBe(move(el, 'milk', 'up'));
  });

  it('a click on something that takes no focus drops the item', async () => {
    const el = mount();
    const log = record(el);
    const h = handle(el, 'eggs');
    h.focus();
    h.click();
    press(h, 'ArrowUp');
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    h.blur(); // focus goes to <body>, the handle stays in the page
    await flush();
    expect(log.slice(-2)).toEqual(['change eggs 1→0 eggs,milk,bread', 'end eggs 1→0 eggs,milk,bread changed']);
    expect(h.getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps focus through a keyed re-render that moves the nodes instead of replacing them', async () => {
    const el = mount();
    el.addEventListener('a11y-reorder-move', (e) => {
      const list = el.querySelector('ul')!;
      for (const key of (e as CustomEvent).detail.order) list.append(item(el, key)); // moves the focused handle too
    });
    const h = handle(el, 'milk');
    h.focus();
    h.click();
    press(h, 'ArrowDown');
    await flush();
    expect(el.order).toEqual(['eggs', 'milk', 'bread']);
    expect(document.activeElement).toBe(h);
    expect(h.getAttribute('aria-pressed')).toBe('true'); // still picked up: a move isn't a drop
  });

  it('ends the gesture with a cancel when the picked-up item is removed', async () => {
    const el = mount();
    const log = record(el);
    handle(el, 'bread').click();
    item(el, 'bread').remove();
    await flush();
    // The removed node: no longer in the list.
    expect(log.slice(-2)).toEqual(['cancel bread 2→2 milk,eggs,bread (wrong item)', 'end bread 2→2 milk,eggs,bread kept (wrong item)']);
    expect(el.order).toEqual(['milk', 'eggs']);
  });

  it("doesn't take focus back once the user moved it elsewhere", async () => {
    const el = mount();
    document.body.insertAdjacentHTML('beforeend', '<input id="after">');
    handle(el, 'milk').focus();
    document.getElementById('after')!.focus();
    el.querySelector('ul')!.innerHTML = ['milk', 'eggs', 'bread'].map((k) => row(k, NAMES[k]!)).join('');
    await flush();
    expect(document.activeElement?.id).toBe('after');
  });
});

describe('a11y-reorder: move buttons', () => {
  it('a click is one complete move: a change event and an announcement', () => {
    vi.useFakeTimers();
    const el = mount();
    const log = record(el);
    move(el, 'eggs', 'up').click();
    expect(log).toEqual(['change eggs 1→0 eggs,milk,bread']);
    expect(announced()).toBe('Eggs moved to position 1 of 3.');
  });

  it('ignores a click on a button at an end (aria-disabled)', () => {
    const el = mount();
    const log = record(el);
    move(el, 'milk', 'up').click();
    move(el, 'bread', 'down').click();
    expect(log).toEqual([]);
  });

  it('keeps focus on the same button of the moved item through a re-render', async () => {
    const el = mount();
    rerenderOnEvents(el);
    move(el, 'milk', 'down').focus();
    move(el, 'milk', 'down').click();
    await flush();
    expect(el.order).toEqual(['eggs', 'milk', 'bread']);
    expect(document.activeElement).toBe(move(el, 'milk', 'down'));
  });

  it('moves focus to the opposite button once the item reaches an end', async () => {
    const el = mount();
    rerenderOnEvents(el);
    move(el, 'eggs', 'up').focus();
    move(el, 'eggs', 'up').click();
    await flush();
    expect(el.order).toEqual(['eggs', 'milk', 'bread']);
    expect(move(el, 'eggs', 'up').getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(move(el, 'eggs', 'down'));
  });

  it('supports first and last', async () => {
    const el = mount(`<ul>${['milk', 'eggs', 'bread'].map((k) => row(k, NAMES[k]!, '<button data-reorder-move="first">⇈</button><button data-reorder-move="last">⇊</button>')).join('')}</ul>`);
    const log = record(el);
    expect(move(el, 'eggs', 'first').getAttribute('aria-label')).toBe('Move Eggs to the top');
    expect(move(el, 'eggs', 'last').getAttribute('aria-label')).toBe('Move Eggs to the bottom');
    move(el, 'milk', 'last').click();
    expect(log).toEqual(['change milk 0→2 eggs,bread,milk']);
  });
});

/** A pointer event jsdom can dispatch: a plain bubbling event carrying the fields the drag reads. */
function pointer(target: Element, type: string, clientY: number): void {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerId: 1, isPrimary: true, button: 0, clientY });
  target.dispatchEvent(e);
}

/** Gives the rows a layout (jsdom has none): 40 px each, from the top. */
function layOut(el: ReorderElement): void {
  el.querySelectorAll<HTMLElement>('[data-reorder-item]').forEach((row, i) => {
    row.getBoundingClientRect = () => ({ top: i * 40, bottom: i * 40 + 40, height: 40, left: 0, right: 100, width: 100, x: 0, y: i * 40, toJSON: () => ({}) });
  });
}

describe('a11y-reorder: end event', () => {
  it('ends a keyboard drop after a move, after its change, with changed', () => {
    const el = mount();
    const log = record(el);
    const h = handle(el, 'milk');
    h.click();
    press(h, 'ArrowDown');
    h.click();
    expect(log.slice(-2)).toEqual(['change milk 0→1 eggs,milk,bread', 'end milk 0→1 eggs,milk,bread changed']);
  });

  it('ends a drop in place, which fires no change', () => {
    const el = mount();
    const log = record(el);
    const h = handle(el, 'eggs');
    h.click();
    press(h, 'ArrowDown');
    press(h, 'ArrowUp'); // back where it was
    h.click();
    expect(log.filter((line) => !line.startsWith('move'))).toEqual(['start eggs 1→1 milk,eggs,bread', 'end eggs 1→1 milk,eggs,bread kept']);
  });

  it('ends a Tab away from the picked-up handle', () => {
    const el = mount();
    document.body.insertAdjacentHTML('beforeend', '<input id="after">');
    const log = record(el);
    const h = handle(el, 'milk');
    h.focus();
    h.click();
    press(h, 'ArrowDown');
    document.getElementById('after')!.focus();
    expect(log.slice(-2)).toEqual(['change milk 0→1 eggs,milk,bread', 'end milk 0→1 eggs,milk,bread changed']);
  });

  it('ends an Escape cancel, after its cancel, with the original order', () => {
    const el = mount();
    const log = record(el);
    const h = handle(el, 'bread');
    h.click();
    press(h, 'Home');
    press(h, 'Escape');
    expect(log.slice(-2)).toEqual(['cancel bread 2→2 milk,eggs,bread', 'end bread 2→2 milk,eggs,bread kept']);
  });

  it('ends a drag released past an item, after its change', () => {
    const el = mount();
    layOut(el);
    const log = record(el);
    const h = handle(el, 'milk');
    pointer(h, 'pointerdown', 20);
    pointer(h, 'pointermove', 70); // past eggs' middle (60)
    pointer(h, 'pointerup', 70);
    expect(log).toEqual([
      'start milk 0→0 milk,eggs,bread',
      'change milk 0→1 eggs,milk,bread',
      'end milk 0→1 eggs,milk,bread changed',
    ]);
  });

  it('ends a drag cancelled with Escape, or released where it started', () => {
    const el = mount();
    layOut(el);
    const log = record(el);
    const h = handle(el, 'eggs');
    pointer(h, 'pointerdown', 60);
    pointer(h, 'pointermove', 110);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    pointer(h, 'pointerdown', 60);
    pointer(h, 'pointermove', 70); // started, but short of bread's middle (100)
    pointer(h, 'pointerup', 70);
    expect(log).toEqual([
      'start eggs 1→1 milk,eggs,bread',
      'cancel eggs 1→1 milk,eggs,bread',
      'end eggs 1→1 milk,eggs,bread kept',
      'start eggs 1→1 milk,eggs,bread',
      'cancel eggs 1→1 milk,eggs,bread',
      'end eggs 1→1 milk,eggs,bread kept',
    ]);
  });

  it('ends a pick-up whose item was removed, after its cancel', async () => {
    const el = mount();
    const log = record(el);
    handle(el, 'milk').click();
    item(el, 'milk').remove();
    await flush();
    expect(log.slice(-2).map((line) => line.replace(' (wrong item)', ''))).toEqual([
      'cancel milk 0→0 milk,eggs,bread',
      'end milk 0→0 milk,eggs,bread kept',
    ]);
  });

  it('fires no end without a start: a move button, or a press under the drag threshold', () => {
    const el = mount();
    layOut(el);
    const log = record(el);
    move(el, 'eggs', 'up').click();
    const h = handle(el, 'bread');
    pointer(h, 'pointerdown', 100);
    pointer(h, 'pointermove', 102); // under 4 px: still a click
    pointer(h, 'pointerup', 102);
    expect(log).toEqual(['change eggs 1→0 eggs,milk,bread']);
  });

  it('follows scrolls only while a drag is on: released or removed, it stops listening', () => {
    for (const end of ['release', 'remove'] as const) {
      // On the prototype: the element adds it through safe-dom's `doc`, which calls the built-in.
      const added = vi.spyOn(EventTarget.prototype, 'addEventListener');
      const removed = vi.spyOn(EventTarget.prototype, 'removeEventListener');
      const scrollHandlers = (spy: typeof added) =>
        spy.mock.calls.filter(([type], i) => type === 'scroll' && spy.mock.contexts[i] === document).map(([, handler]) => handler);
      const el = mount();
      layOut(el);
      const h = handle(el, 'milk');
      pointer(h, 'pointerdown', 20);
      pointer(h, 'pointermove', 30);
      const row = el.querySelector<HTMLElement>('[data-reorder-item="milk"]')!;
      row.style.transform = 'none';
      document.dispatchEvent(new Event('scroll')); // a scroll during the drag lays it out again
      expect(row.style.transform).toBe('translateY(10px)');
      if (end === 'release') pointer(h, 'pointerup', 30);
      else el.remove();
      expect(scrollHandlers(added)).toHaveLength(1);
      expect(scrollHandlers(removed)).toEqual(scrollHandlers(added));
      added.mockRestore();
      removed.mockRestore();
      el.remove();
    }
  });

  it('fires no end once the element is removed mid-drag', () => {
    const el = mount();
    layOut(el);
    const log = record(el);
    const h = handle(el, 'milk');
    pointer(h, 'pointerdown', 20);
    pointer(h, 'pointermove', 70);
    el.remove();
    expect(log.some((line) => line.startsWith('end'))).toBe(false);
  });
});
