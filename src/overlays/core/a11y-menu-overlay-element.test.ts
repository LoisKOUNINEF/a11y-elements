import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { A11yMenuOverlayElement } from './a11y-menu-overlay-element.js';

class TestMenu extends A11yMenuOverlayElement {}
customElements.define('test-menu-overlay', TestMenu);

let anchor: HTMLButtonElement;

beforeEach(() => {
  anchor = document.createElement('button');
  anchor.id = 'trigger';
  document.body.appendChild(anchor);
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount(): TestMenu {
  const el = document.createElement('test-menu-overlay') as TestMenu;
  el.setAttribute('anchor', 'trigger');
  el.innerHTML = `
    <div role="menuitem" data-value="edit">Edit</div>
    <div role="menuitem" data-value="delete" aria-disabled="true">Delete</div>
    <div role="menuitem" data-value="share">Share</div>
  `;
  document.body.appendChild(el);
  return el;
}

describe('A11yMenuOverlayElement', () => {
  it('sets role=menu on the wrapper', () => {
    const el = mount();
    el.open = true;
    expect(document.querySelector('.a11y-anchored-overlay-wrapper')!.getAttribute('role')).toBe('menu');
  });

  it('never uses a focus trap — Escape closes it directly (roving tabindex, not trapped)', () => {
    const el = mount();
    el.open = true;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.open).toBe(false);
  });

  it('gives the first item tabindex=0 and the rest -1, and focuses the first enabled item on open', () => {
    const el = mount();
    el.open = true;
    const items = [...el.querySelectorAll('[role="menuitem"]')];
    expect(items.map((i) => i.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    expect(document.activeElement).toBe(items[0]);
  });

  it('ArrowDown/ArrowUp move roving tabindex and focus across every item, aria-disabled ones included, wrapping around', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    const [edit, del, share] = [...el.querySelectorAll('[role="menuitem"]')] as HTMLElement[];
    const down = () => wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));

    down();
    expect(document.activeElement).toBe(del); // aria-disabled: reached, so it can be found (APG)
    expect(del!.getAttribute('tabindex')).toBe('0');
    expect(edit!.getAttribute('tabindex')).toBe('-1');
    down();
    expect(document.activeElement).toBe(share);
    down();
    expect(document.activeElement).toBe(edit); // wraps back to the first item
  });

  it('opens on the first available item, past an aria-disabled first one, which stays reachable', () => {
    const el = document.createElement('test-menu-overlay') as TestMenu;
    el.setAttribute('anchor', 'trigger');
    el.innerHTML = '<div role="menuitem" aria-disabled="true">Archive</div><div role="menuitem">Edit</div>';
    document.body.appendChild(el);
    el.open = true;
    const [archive, edit] = [...el.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    expect(document.activeElement).toBe(edit);
    expect([archive, edit].map((i) => i!.getAttribute('tabindex'))).toEqual(['-1', '0']);
    document.querySelector('.a11y-anchored-overlay-wrapper')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(archive);
  });

  it('opens on the first item when every item is aria-disabled', () => {
    const el = document.createElement('test-menu-overlay') as TestMenu;
    el.setAttribute('anchor', 'trigger');
    el.innerHTML = '<div role="menuitem" aria-disabled="true">Archive</div><div role="menuitem" aria-disabled="true">Edit</div>';
    document.body.appendChild(el);
    el.open = true;
    expect(document.activeElement!.textContent).toBe('Archive');
  });

  it('Enter and Space on an aria-disabled item do nothing: no click, the menu stays open', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    const del = el.querySelector<HTMLElement>('[data-value="delete"]')!;
    const onClick = vi.fn();
    del.addEventListener('click', onClick);
    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(del);
    for (const key of ['Enter', ' ']) {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      wrapper.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    }
    expect(onClick).not.toHaveBeenCalled();
    expect(el.open).toBe(true);
  });

  it('treats natively disabled items as disabled: never focused, never the Tab stop', () => {
    const el = document.createElement('test-menu-overlay') as TestMenu;
    el.setAttribute('anchor', 'trigger');
    el.innerHTML = '<button role="menuitem" disabled>Edit</button><button role="menuitem">Delete</button><button role="menuitem">Share</button>';
    document.body.appendChild(el);
    el.open = true;
    const [edit, del, share] = [...el.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    expect(document.activeElement).toBe(del);
    expect([edit, del, share].map((i) => i!.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(del); // wrapped past the disabled first item
  });

  it.each([
    ['ArrowDown', 'share'],
    ['ArrowUp', 'edit'],
  ])('%s from a pointer-focused disabled item moves to its enabled neighbour', (key, expected) => {
    const el = mount();
    el.open = true;
    const disabled = el.querySelector<HTMLElement>('[aria-disabled="true"]')!;
    disabled.focus(); // a click on it focuses it (tabindex=-1)
    document.querySelector('.a11y-anchored-overlay-wrapper')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    expect((document.activeElement as HTMLElement).dataset.value).toBe(expected);
    expect(el.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });

  it('asks for a visible focus ring when arrow keys move focus', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(focusSpy).toHaveBeenCalledWith({ focusVisible: true });
  });

  it('Home/End jump to the first/last enabled item', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    const [edit, , share] = [...el.querySelectorAll('[role="menuitem"]')] as HTMLElement[];

    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(share);
    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(edit);
  });

  it('Enter/Space on the focused item triggers a real click on it', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    const edit = el.querySelector('[role="menuitem"]') as HTMLElement;
    const spy = vi.fn();
    edit.addEventListener('click', spy);

    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('closes automatically after an enabled item is clicked, by mouse', () => {
    const el = mount();
    el.open = true;
    const edit = el.querySelector('[role="menuitem"]') as HTMLElement;
    edit.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.open).toBe(false);
  });

  it('does not close when a disabled item is clicked', () => {
    const el = mount();
    el.open = true;
    const disabled = el.querySelector('[aria-disabled="true"]') as HTMLElement;
    disabled.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.open).toBe(true);
  });

  it('a click on an item with a disabled attribute is stopped too, as Enter and Space are', () => {
    const el = mount();
    el.open = true;
    const item = el.querySelector('[data-value="share"]') as HTMLElement;
    item.setAttribute('disabled', '');
    const onItem = vi.fn();
    item.addEventListener('click', onItem);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    item.dispatchEvent(click);
    expect(onItem).not.toHaveBeenCalled();
    expect(el.open).toBe(true);
  });

  it('a click on an aria-disabled item reaches none of its own click listeners, as the keyboard skips it', () => {
    const el = mount();
    el.open = true;
    const disabled = el.querySelector('[aria-disabled="true"]') as HTMLElement;
    const onItem = vi.fn();
    disabled.addEventListener('click', onItem);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    disabled.dispatchEvent(click);
    expect(onItem).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(true); // a disabled link item doesn't navigate either
    expect(el.open).toBe(true);
  });

  it('closes when focus moves outside the menu (focusout to an unrelated element)', () => {
    const el = mount();
    el.open = true;
    const outside = document.createElement('div');
    document.body.appendChild(outside);
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;

    wrapper.dispatchEvent(new FocusEvent('focusout', { relatedTarget: outside }));
    expect(el.open).toBe(false);
  });

  it('unbinds menu keyboard handling on close (no stale listeners fire on a detached wrapper)', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    el.open = false;
    wrapper.dispatchEvent(new Event('transitionend'));

    // Re-dispatching on the now-detached wrapper must not throw or do anything.
    expect(() => wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))).not.toThrow();
  });

  it('falls back to focusing the wrapper when there are zero menu items, instead of leaving focus stranded', () => {
    const el = document.createElement('test-menu-overlay') as TestMenu;
    el.setAttribute('anchor', 'trigger');
    document.body.appendChild(el);

    expect(() => (el.open = true)).not.toThrow();
    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    expect(document.activeElement).toBe(wrapper);
    expect(wrapper.getAttribute('tabindex')).toBe('-1');
  });
});

function key(target: Element, k: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
}

function mountCheckable(): TestMenu {
  const el = document.createElement('test-menu-overlay') as TestMenu;
  el.setAttribute('anchor', 'trigger');
  el.innerHTML = `
    <div role="menuitemcheckbox" id="wrap">Word wrap</div>
    <div role="menuitemcheckbox" id="ruler" aria-checked="true">Ruler</div>
    <div role="group" aria-label="Size">
      <div role="menuitemradio" id="small" aria-checked="true">Small</div>
      <div role="menuitemradio" id="large">Large</div>
    </div>
    <div role="group" aria-label="Theme">
      <div role="menuitemradio" id="light" aria-checked="true">Light</div>
      <div role="menuitemradio" id="dark">Dark</div>
    </div>
    <div role="menuitem" id="more">More…</div>
  `;
  document.body.appendChild(el);
  return el;
}

describe('A11yMenuOverlayElement — menuitemcheckbox / menuitemradio', () => {
  const $ = (id: string) => document.getElementById(id)!;
  const wrapper = () => document.querySelector('.a11y-anchored-overlay-wrapper')!;

  it('navigates them with the arrow keys and Home/End, as plain items', () => {
    const el = mountCheckable();
    el.open = true;
    expect(document.activeElement).toBe($('wrap'));
    key(wrapper(), 'ArrowDown');
    expect(document.activeElement).toBe($('ruler'));
    key(wrapper(), 'ArrowDown');
    expect(document.activeElement).toBe($('small'));
    key(wrapper(), 'End');
    expect(document.activeElement).toBe($('more'));
    expect($('more').getAttribute('tabindex')).toBe('0');
    expect($('small').getAttribute('tabindex')).toBe('-1');
  });

  it('gives a checkable item without aria-checked an explicit "false"', () => {
    const el = mountCheckable();
    el.open = true;
    expect($('wrap').getAttribute('aria-checked')).toBe('false');
    expect($('large').getAttribute('aria-checked')).toBe('false');
  });

  it('a click toggles a checkbox item and closes the menu; its own listener already sees the new state', () => {
    const el = mountCheckable();
    el.open = true;
    let seen: string | null = null;
    $('wrap').addEventListener('click', () => (seen = $('wrap').getAttribute('aria-checked')));
    $('wrap').click();
    expect(seen).toBe('true');
    expect($('wrap').getAttribute('aria-checked')).toBe('true');
    expect(el.open).toBe(false);
  });

  it('a click on a radio item checks it and unchecks the others of its group only', () => {
    const el = mountCheckable();
    el.open = true;
    $('large').click();
    expect(['small', 'large', 'light', 'dark'].map((id) => $(id).getAttribute('aria-checked'))).toEqual(['false', 'true', 'true', 'false']);
  });

  it('a click on the checked radio item keeps it checked', () => {
    const el = mountCheckable();
    el.open = true;
    $('small').click();
    expect($('small').getAttribute('aria-checked')).toBe('true');
  });

  it('radio items outside any group form one group of the menu', () => {
    const el = document.createElement('test-menu-overlay') as TestMenu;
    el.setAttribute('anchor', 'trigger');
    el.innerHTML = `<div role="menuitemradio" id="a" aria-checked="true">A</div><div role="menuitemradio" id="b">B</div>`;
    document.body.appendChild(el);
    el.open = true;
    $('b').click();
    expect($('a').getAttribute('aria-checked')).toBe('false');
    expect($('b').getAttribute('aria-checked')).toBe('true');
  });

  it('Space toggles a checkable item and keeps the menu open; Enter toggles it and closes', () => {
    const el = mountCheckable();
    el.open = true;
    key(wrapper(), ' ');
    expect($('wrap').getAttribute('aria-checked')).toBe('true');
    expect(el.open).toBe(true);
    expect(document.activeElement).toBe($('wrap'));
    key(wrapper(), 'Enter');
    expect($('wrap').getAttribute('aria-checked')).toBe('false');
    expect(el.open).toBe(false);
  });

  it('Space on a plain item still activates it and closes the menu', () => {
    const el = mountCheckable();
    el.open = true;
    key(wrapper(), 'End');
    key(wrapper(), ' ');
    expect(el.open).toBe(false);
  });

  it('an aria-disabled checkable item is reached, but neither a key nor a click toggles it or closes the menu', () => {
    const el = mountCheckable();
    $('ruler').setAttribute('aria-disabled', 'true');
    el.open = true;
    key(wrapper(), 'ArrowDown');
    expect(document.activeElement).toBe($('ruler'));
    key(wrapper(), ' ');
    expect($('ruler').getAttribute('aria-checked')).toBe('true');
    $('ruler').click();
    expect($('ruler').getAttribute('aria-checked')).toBe('true');
    expect(el.open).toBe(true);
  });

  it('a click listener that cancels the click (preventDefault) leaves the state as it was', () => {
    const el = mountCheckable();
    el.open = true;
    $('wrap').addEventListener('click', (e) => e.preventDefault());
    $('wrap').click();
    expect($('wrap').getAttribute('aria-checked')).toBe('false');
  });
});

describe('A11yMenuOverlayElement — typeahead', () => {
  const wrapper = () => document.querySelector('.a11y-anchored-overlay-wrapper')!;

  function mountNames(): TestMenu {
    const el = document.createElement('test-menu-overlay') as TestMenu;
    el.setAttribute('anchor', 'trigger');
    el.innerHTML = `
      <div role="menuitem" id="t-copy">Copy</div>
      <div role="menuitem" id="t-cut">Cut</div>
      <div role="menuitem" id="t-paste">Paste</div>
      <div role="menuitem" id="t-close" aria-disabled="true">Close</div>
      <div role="menuitemcheckbox" id="t-caps" aria-label="Capitals"><span aria-hidden="true">Aa</span></div>
      <div role="menuitem" id="t-delete">  Delete  </div>
    `;
    document.body.appendChild(el);
    return el;
  }

  afterEach(() => vi.useRealTimers());

  it('a letter moves focus to the next enabled item starting with it, case-insensitively, wrapping', () => {
    vi.useFakeTimers();
    const el = mountNames();
    el.open = true;
    const e = key(wrapper(), 'd');
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement!.id).toBe('t-delete'); // leading spaces ignored
    vi.advanceTimersByTime(600);
    key(wrapper(), 'P');
    expect(document.activeElement!.id).toBe('t-paste');
  });

  it('repeating one letter cycles through the items starting with it, aria-disabled ones included', () => {
    vi.useFakeTimers();
    const el = mountNames();
    el.open = true; // focus on Copy
    key(wrapper(), 'c');
    expect(document.activeElement!.id).toBe('t-cut');
    key(wrapper(), 'c');
    expect(document.activeElement!.id).toBe('t-close'); // aria-disabled: found, not activated
    key(wrapper(), 'c');
    expect(document.activeElement!.id).toBe('t-caps'); // aria-label counts
    key(wrapper(), 'c');
    expect(document.activeElement!.id).toBe('t-copy');
  });

  it('letters typed in quick succession match a longer prefix; a pause starts over', () => {
    vi.useFakeTimers();
    const el = mountNames();
    el.open = true;
    key(wrapper(), 'c');
    key(wrapper(), 'a');
    expect(document.activeElement!.id).toBe('t-caps');
    vi.advanceTimersByTime(600);
    key(wrapper(), 'p');
    expect(document.activeElement!.id).toBe('t-paste');
  });

  it('no match leaves focus where it is', () => {
    vi.useFakeTimers();
    const el = mountNames();
    el.open = true;
    key(wrapper(), 'z');
    expect(document.activeElement!.id).toBe('t-copy');
  });

  it('ignores keys with Ctrl, Meta or Alt, and Space stays activation', () => {
    vi.useFakeTimers();
    const el = mountNames();
    el.open = true;
    const e = key(wrapper(), 'p', { ctrlKey: true });
    expect(e.defaultPrevented).toBe(false);
    key(wrapper(), 'p', { metaKey: true });
    key(wrapper(), 'p', { altKey: true });
    expect(document.activeElement!.id).toBe('t-copy');
  });

  it('starts fresh on the next open', () => {
    vi.useFakeTimers();
    const el = mountNames();
    el.open = true;
    key(wrapper(), 'c');
    el.open = false;
    el.open = true;
    key(wrapper(), 'p');
    expect(document.activeElement!.id).toBe('t-paste');
  });
});
