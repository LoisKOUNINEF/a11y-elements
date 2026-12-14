import { afterEach, describe, expect, it } from 'vitest';
import './define.js';
import '../../overlays/dropdown/define.js';
import type { ToolbarElement } from './toolbar.element.js';

afterEach(() => {
  document.body.innerHTML = '';
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const MARKUP = `
  <button id="b">Bold</button>
  <button id="i">Italic</button>
  <button id="u">Underline</button>`;

function mount(attrs: Record<string, string> = {}, innerHtml = MARKUP, parent: Element = document.body): ToolbarElement {
  const el = document.createElement('a11y-toolbar') as ToolbarElement;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.innerHTML = innerHtml;
  parent.appendChild(el);
  return el;
}

const $ = (id: string) => document.getElementById(id)!;
const tabStops = (el: Element) => [...el.querySelectorAll('[tabindex="0"]')].map((n) => n.id);
const key = (target: Element, k: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
};
/** Focuses `from`, presses `k` on it, and returns the focused element's id. */
const press = (from: string, k: string, init?: KeyboardEventInit) => {
  $(from).focus();
  key($(from), k, init);
  return document.activeElement?.id;
};

describe('a11y-toolbar', () => {
  it('sets role="toolbar" and aria-orientation', () => {
    const el = mount();
    expect(el.getAttribute('role')).toBe('toolbar');
    expect(el.getAttribute('aria-orientation')).toBe('horizontal');
  });

  it("keeps the consumer's own role and aria-label", () => {
    const el = mount({ role: 'group', 'aria-label': 'Formatting' });
    expect(el.getAttribute('role')).toBe('group');
    expect(el.getAttribute('aria-label')).toBe('Formatting');
  });

  it('follows the orientation attribute', () => {
    const el = mount({ orientation: 'vertical' });
    expect(el.getAttribute('aria-orientation')).toBe('vertical');
    el.orientation = 'horizontal';
    expect(el.getAttribute('aria-orientation')).toBe('horizontal');
  });

  it('puts exactly one item, the first enabled one, in the Tab order', () => {
    const el = mount({}, `<button id="a" disabled>A</button><button id="b">B</button><span id="c" role="button">C</span><span id="d" tabindex="0">D</span>`);
    expect(tabStops(el)).toEqual(['b']);
    expect($('a').getAttribute('tabindex')).toBe('-1');
    expect($('c').getAttribute('tabindex')).toBe('-1');
    expect($('d').getAttribute('tabindex')).toBe('-1');
  });

  it('ArrowRight/ArrowLeft move focus and the tab stop, wrapping at both ends', () => {
    const el = mount();
    expect(press('b', 'ArrowRight')).toBe('i');
    expect(tabStops(el)).toEqual(['i']);
    expect(press('i', 'ArrowRight')).toBe('u');
    expect(press('u', 'ArrowRight')).toBe('b');
    expect(press('b', 'ArrowLeft')).toBe('u');
    expect(press('u', 'ArrowLeft')).toBe('i');
    expect(tabStops(el)).toEqual(['i']);
  });

  it('Home/End go to the first/last item, and handled keys are preventDefault-ed', () => {
    mount();
    $('i').focus();
    expect(key($('i'), 'End').defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('u');
    expect(press('u', 'Home')).toBe('b');
  });

  it('swaps Left/Right in right-to-left text', () => {
    mount({ dir: 'rtl', style: 'direction: rtl' });
    expect(press('b', 'ArrowLeft')).toBe('i');
    expect(press('i', 'ArrowRight')).toBe('b');
    expect(press('b', 'ArrowRight')).toBe('u');
  });

  it('vertical: Up/Down move focus, Left/Right are left alone', () => {
    mount({ orientation: 'vertical' });
    expect(press('b', 'ArrowDown')).toBe('i');
    expect(press('i', 'ArrowUp')).toBe('b');
    expect(press('b', 'ArrowUp')).toBe('u');
    $('u').focus();
    expect(key($('u'), 'ArrowRight').defaultPrevented).toBe(false);
    expect(document.activeElement?.id).toBe('u');
  });

  it('horizontal: Up/Down, Enter, Space and modified keys are left alone', () => {
    mount();
    $('b').focus();
    for (const k of ['ArrowUp', 'ArrowDown', 'Enter', ' ']) {
      expect(key($('b'), k).defaultPrevented, k).toBe(false);
    }
    for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
      expect(key($('b'), 'ArrowRight', { [mod]: true }).defaultPrevented, mod).toBe(false);
    }
    expect(document.activeElement?.id).toBe('b');
  });

  it('a nested dropdown trigger keeps ArrowDown, and still roves with ArrowLeft/Right', async () => {
    const el = mount({}, `<button id="b">Bold</button><button id="size">Size</button>
      <a11y-dropdown anchor="size"><div role="menuitem" id="m1">Small</div><div role="menuitem" id="m2">Large</div></a11y-dropdown>`);
    await flush();
    expect(el.items.map((n) => n.id)).toEqual(['b', 'size']);
    $('size').focus();
    expect(key($('size'), 'ArrowDown').defaultPrevented).toBe(true); // the dropdown's
    await flush();
    expect(document.querySelector<HTMLElement & { open: boolean }>('a11y-dropdown')!.open).toBe(true);
    expect(tabStops(el)).toEqual(['size']);
    document.querySelector<HTMLElement & { close: () => void }>('a11y-dropdown')!.close();
    expect(press('size', 'ArrowLeft')).toBe('b');
  });

  it('ignores keys from controls in a nested toolbar or menu', () => {
    const el = mount({}, `<button id="b">B</button><div role="menu"><button id="m">M</button></div>
      <div role="toolbar"><button id="n">N</button></div><button id="c">C</button>`);
    expect(el.items.map((n) => n.id)).toEqual(['b', 'c']);
    expect(press('m', 'ArrowRight')).toBe('m');
    expect($('m').hasAttribute('tabindex')).toBe(false);
  });

  it('skips disabled items; aria-disabled ones stay focusable', () => {
    mount({}, `<button id="a">A</button><button id="b" disabled>B</button><button id="c" aria-disabled="true">C</button>`);
    expect(press('a', 'ArrowRight')).toBe('c');
    expect(press('c', 'ArrowRight')).toBe('a');
    expect(press('a', 'End')).toBe('c');
  });

  it('skips hidden items', () => {
    const el = mount({}, `<button id="a" hidden>A</button><span hidden><button id="b">B</button></span><button id="c">C</button>`);
    expect(el.items.map((n) => n.id)).toEqual(['c']);
    expect(tabStops(el)).toEqual(['c']);
  });

  it('follows items added and removed', async () => {
    const el = mount();
    const extra = document.createElement('button');
    extra.id = 'x';
    el.prepend(extra);
    await flush();
    expect(extra.getAttribute('tabindex')).toBe('-1');
    expect(tabStops(el)).toEqual(['b']);
    expect(press('b', 'ArrowLeft')).toBe('x');

    $('i').remove();
    await flush();
    expect(press('b', 'ArrowRight')).toBe('u');
  });

  it('gives the tab stop to the next enabled item when its item is removed', async () => {
    const el = mount();
    press('b', 'ArrowRight'); // stop on #i
    $('i').remove();
    await flush();
    expect(tabStops(el)).toEqual(['u']);
  });

  it('gives the tab stop to the next enabled item when its item is disabled, wrapping', async () => {
    const el = mount();
    press('b', 'End'); // stop on #u
    $('u').setAttribute('disabled', '');
    await flush();
    expect(tabStops(el)).toEqual(['b']);
  });

  it('a disabled fieldset around it leaves no item focusable; enabled again, the stop is back', async () => {
    const form = document.createElement('form');
    const fieldset = document.createElement('fieldset');
    form.append(fieldset);
    document.body.append(form);
    const el = mount({}, MARKUP, fieldset);
    press('b', 'ArrowRight'); // stop on #i

    fieldset.disabled = true;
    el.append(document.createElement('button')); // a sync while everything is disabled
    await flush();
    expect(el.items.every((n) => n.matches(':disabled'))).toBe(true);
    expect(tabStops(el)).toEqual(['i']); // kept: disabled, it isn't focusable anyway (checked in e2e)

    fieldset.disabled = false;
    expect(tabStops(el)).toEqual(['i']);
    expect(press('i', 'ArrowRight')).toBe('u');
  });

  it('a disabled fieldset inside it is followed too', async () => {
    const el = mount({}, `<fieldset id="fs"><button id="a">A</button><button id="b">B</button></fieldset><button id="c">C</button>`);
    expect(tabStops(el)).toEqual(['a']);
    $('fs').setAttribute('disabled', '');
    await flush();
    expect(tabStops(el)).toEqual(['c']);
    $('fs').removeAttribute('disabled');
    await flush();
    expect(tabStops(el)).toEqual(['c']);
  });

  it('focus or a click on an item moves the tab stop', () => {
    const el = mount({}, `<button id="a">A</button><button id="b"><span id="inner">B</span></button><button id="c">C</button>`);
    $('c').focus();
    expect(tabStops(el)).toEqual(['c']);
    $('inner').click(); // Safari: a click without focus
    expect(tabStops(el)).toEqual(['b']);
  });

  it('keeps working after being moved', async () => {
    const el = mount();
    const host = document.createElement('div');
    document.body.append(host);
    host.append(el);
    expect(press('b', 'ArrowRight')).toBe('i');
  });
});
