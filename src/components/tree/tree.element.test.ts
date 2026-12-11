import { afterEach, describe, expect, it, vi } from 'vitest';
import './define.js';
import type { TreeActivateDetail, TreeElement, TreeToggleDetail } from './tree.element.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const node = (key: string, label: string, children = '', attrs = '') => `
  <li data-tree-item="${key}" ${attrs}>
    <span data-tree-label><span data-tree-toggle></span>${label}</span>
    ${children ? `<ul data-tree-group>${children}</ul>` : ''}
  </li>`;

// fruits (open) > apple, banana, cherry (closed) > bing; vegetables (closed) > carrot; grains (lazy)
const MARKUP = `<ul>
  ${node('fruits', 'Fruits', node('apple', 'Apple') + node('banana', 'Banana') + node('cherry', 'Cherry', node('bing', 'Bing')), 'data-tree-expanded')}
  ${node('vegetables', 'Vegetables', node('carrot', 'Carrot'))}
  ${node('grains', 'Grains', '', 'data-tree-parent')}
</ul>`;

function mount(attrs: Record<string, string> = {}, innerHtml = MARKUP, parent: ParentNode = document.body): TreeElement {
  const el = document.createElement('a11y-tree') as TreeElement;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.innerHTML = innerHtml;
  parent.appendChild(el);
  return el;
}

const item = (el: Element, key: string) => el.querySelector<HTMLElement>(`[data-tree-item="${key}"]`)!;
const label = (el: Element, key: string) => item(el, key).querySelector<HTMLElement>('[data-tree-label]')!;
const group = (el: Element, key: string) => item(el, key).querySelector<HTMLElement>('[data-tree-group]')!;
const press = (target: Element, key: string, init: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
const tabStops = (el: Element) => [...el.querySelectorAll('[tabindex="0"]')].map((i) => i.getAttribute('data-tree-item'));

describe('a11y-tree', () => {
  describe('roles and structure', () => {
    it('sets tree/treeitem/group roles, names the tree, and names each item by its label', () => {
      const el = mount({ label: 'Food' });
      const root = el.querySelector('ul')!;
      expect(root.getAttribute('role')).toBe('tree');
      expect(root.getAttribute('aria-label')).toBe('Food');
      expect(root.classList.contains('a11y-tree__root')).toBe(true);

      const fruits = item(el, 'fruits');
      expect(fruits.getAttribute('role')).toBe('treeitem');
      expect(fruits.getAttribute('aria-labelledby')).toBe(label(el, 'fruits').id);
      expect(label(el, 'fruits').id).toMatch(/^a11y-tree-label-/);
      expect(group(el, 'fruits').getAttribute('role')).toBe('group');
    });

    it('an empty tree has no root and no Tab stop, and takes items added later', async () => {
      const el = mount({ label: 'Food' }, '');
      expect(tabStops(el)).toEqual([]);
      el.innerHTML = MARKUP;
      await flush();
      expect(el.querySelector('ul')!.getAttribute('role')).toBe('tree');
      expect(tabStops(el)).toEqual(['fruits']);
    });

    it('keeps aria-labelledby the consumer put on the root list', () => {
      const el = mount({ label: 'Food' }, MARKUP.replace('<ul>', '<ul aria-labelledby="heading">'));
      expect(el.querySelector('ul')!.hasAttribute('aria-label')).toBe(false);
    });

    it('computes aria-level, aria-setsize and aria-posinset', () => {
      const el = mount();
      expect(item(el, 'vegetables').getAttribute('aria-level')).toBe('1');
      expect(item(el, 'vegetables').getAttribute('aria-setsize')).toBe('3');
      expect(item(el, 'vegetables').getAttribute('aria-posinset')).toBe('2');
      expect(item(el, 'banana').getAttribute('aria-level')).toBe('2');
      expect(item(el, 'banana').getAttribute('aria-posinset')).toBe('2');
      expect(item(el, 'bing').getAttribute('aria-level')).toBe('3');
      expect(item(el, 'bing').getAttribute('aria-setsize')).toBe('1');
    });

    it('puts aria-expanded on parents only (lazy ones too) and hides closed groups', () => {
      const el = mount();
      expect(item(el, 'fruits').getAttribute('aria-expanded')).toBe('true');
      expect(item(el, 'vegetables').getAttribute('aria-expanded')).toBe('false');
      expect(item(el, 'grains').getAttribute('aria-expanded')).toBe('false');
      expect(item(el, 'apple').hasAttribute('aria-expanded')).toBe(false);
      expect(group(el, 'fruits').hidden).toBe(false);
      expect(group(el, 'vegetables').hidden).toBe(true);
    });

    it('hides the toggle from assistive tech and from the Tab order', () => {
      const el = mount({}, `<ul><li data-tree-item="a"><button data-tree-toggle></button><span data-tree-label>A</span>
        <ul data-tree-group><li data-tree-item="b"><span data-tree-label>B</span></li></ul></li></ul>`);
      const toggle = el.querySelector('[data-tree-toggle]')!;
      expect(toggle.getAttribute('aria-hidden')).toBe('true');
      expect(toggle.getAttribute('tabindex')).toBe('-1');
      expect(toggle.getAttribute('type')).toBe('button');
      // a non-focusable toggle isn't made focusable
      const plain = mount();
      expect(plain.querySelector('[data-tree-toggle]')!.hasAttribute('tabindex')).toBe(false);
    });

    it('leaves the items of a nested tree to it', () => {
      const el = mount({}, `<ul><li data-tree-item="outer"><span data-tree-label>Outer</span>
        <a11y-tree><ul><li data-tree-item="inner"><span data-tree-label>Inner</span></li></ul></a11y-tree></li></ul>`);
      const inner = item(el, 'inner');
      expect(inner.getAttribute('aria-level')).toBe('1');
      expect(item(el, 'outer').hasAttribute('aria-expanded')).toBe(false);
      expect(tabStops(el)).toEqual(['outer', 'inner']);
    });
  });

  describe('focus', () => {
    it('has one Tab stop: the first item, else the selected one', () => {
      expect(tabStops(mount())).toEqual(['fruits']);
      document.body.innerHTML = '';
      expect(tabStops(mount({ selection: 'single', selected: 'banana' }))).toEqual(['banana']);
    });

    it('moves the Tab stop with focus', () => {
      const el = mount();
      item(el, 'banana').focus();
      expect(tabStops(el)).toEqual(['banana']);
    });

    it('keeps focus on an item re-rendered with the same key', async () => {
      const el = mount();
      item(el, 'banana').focus();
      const fresh = document.createElement('div');
      fresh.innerHTML = node('banana', 'Banana!');
      item(el, 'banana').replaceWith(fresh.firstElementChild!);
      await flush();
      expect(tabStops(el)).toEqual(['banana']);
      expect(document.activeElement).toBe(item(el, 'banana'));
    });

    it('hands focus to the nearest ancestor when the focused item is removed', async () => {
      const el = mount();
      item(el, 'banana').focus();
      item(el, 'banana').remove();
      await flush();
      expect(tabStops(el)).toEqual(['fruits']);
      expect(document.activeElement).toBe(item(el, 'fruits'));
    });

    it('does not take focus back when the tree did not have it', async () => {
      const outside = document.createElement('button');
      document.body.append(outside);
      const el = mount();
      item(el, 'banana').focus();
      outside.focus();
      item(el, 'banana').remove();
      await flush();
      expect(document.activeElement).toBe(outside);
      expect(tabStops(el)).toEqual(['fruits']);
    });

    it('moves focus to a parent when it collapses around the focused item', () => {
      const el = mount();
      item(el, 'banana').focus();
      el.collapse('fruits');
      expect(document.activeElement).toBe(item(el, 'fruits'));
      expect(tabStops(el)).toEqual(['fruits']);
    });

    it('focusItem() reveals and focuses a hidden item', () => {
      const el = mount();
      el.focusItem('carrot');
      expect(item(el, 'vegetables').getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement).toBe(item(el, 'carrot'));
    });

    it('does not take focus back after focus left to nowhere and the item was then removed', async () => {
      const el = mount();
      item(el, 'banana').focus();
      item(el, 'banana').blur(); // focusout with no relatedTarget
      await flush();
      item(el, 'banana').remove();
      await flush();
      expect(document.activeElement).toBe(document.body);
      expect(tabStops(el)).toEqual(['fruits']);
    });

    it('focusItem() and reveal() ignore unknown keys and elements outside the tree', () => {
      const el = mount();
      item(el, 'apple').focus();
      el.focusItem('nope');
      expect(el.reveal(document.body)).toBe(false);
      expect(document.activeElement).toBe(item(el, 'apple'));
    });
  });

  describe('keyboard', () => {
    it('Down/Up move over visible items only, Home/End jump', () => {
      const el = mount();
      item(el, 'fruits').focus();
      press(item(el, 'fruits'), 'ArrowDown');
      expect(document.activeElement).toBe(item(el, 'apple'));
      press(item(el, 'apple'), 'End');
      expect(document.activeElement).toBe(item(el, 'grains'));
      press(item(el, 'grains'), 'ArrowUp');
      expect(document.activeElement).toBe(item(el, 'vegetables'));
      press(item(el, 'vegetables'), 'ArrowUp');
      expect(document.activeElement).toBe(item(el, 'cherry')); // bing is hidden
      press(item(el, 'cherry'), 'Home');
      expect(document.activeElement).toBe(item(el, 'fruits'));
    });

    it('Right opens a parent, then goes to its first child; Left closes it, then goes to the parent', () => {
      const el = mount();
      const cherry = item(el, 'cherry');
      cherry.focus();
      press(cherry, 'ArrowRight');
      expect(cherry.getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement).toBe(cherry);
      press(cherry, 'ArrowRight');
      expect(document.activeElement).toBe(item(el, 'bing'));
      press(item(el, 'bing'), 'ArrowLeft');
      expect(document.activeElement).toBe(cherry);
      press(cherry, 'ArrowLeft');
      expect(cherry.getAttribute('aria-expanded')).toBe('false');
      press(cherry, 'ArrowLeft');
      expect(document.activeElement).toBe(item(el, 'fruits'));
    });

    it('swaps Right and Left in right-to-left text', () => {
      const el = mount();
      const spy = vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl' } as CSSStyleDeclaration);
      const veg = item(el, 'vegetables');
      veg.focus();
      press(veg, 'ArrowLeft');
      expect(veg.getAttribute('aria-expanded')).toBe('true');
      press(veg, 'ArrowRight');
      expect(veg.getAttribute('aria-expanded')).toBe('false');
      spy.mockRestore();
    });

    it('* opens every sibling parent', () => {
      const el = mount();
      const onToggle = vi.fn();
      el.onToggle = onToggle;
      item(el, 'fruits').focus();
      press(item(el, 'fruits'), '*');
      expect(item(el, 'vegetables').getAttribute('aria-expanded')).toBe('true');
      expect(item(el, 'grains').getAttribute('aria-expanded')).toBe('true');
      expect(item(el, 'cherry').getAttribute('aria-expanded')).toBe('false'); // not a sibling
      expect(onToggle).toHaveBeenCalledTimes(2);
    });

    it('typeahead moves to the next visible label starting with the typed letters', () => {
      vi.useFakeTimers();
      const el = mount({}, MARKUP.replace('Grains', 'Cereals'));
      item(el, 'fruits').focus();
      press(item(el, 'fruits'), 'c');
      expect(document.activeElement).toBe(item(el, 'cherry'));
      press(item(el, 'cherry'), 'c'); // same letter again: the next match
      expect(document.activeElement).toBe(item(el, 'grains'));
      vi.advanceTimersByTime(600);
      press(item(el, 'grains'), 'b');
      expect(document.activeElement).toBe(item(el, 'banana'));
      press(item(el, 'banana'), 'a'); // "ba": stays on banana
      expect(document.activeElement).toBe(item(el, 'banana'));
    });

    it('Enter activates; ignores modified keys', () => {
      const el = mount();
      const onActivate = vi.fn();
      const listener = vi.fn((e: Event) => (e as CustomEvent<TreeActivateDetail>).detail);
      el.onActivate = onActivate;
      el.addEventListener('a11y-tree-activate', listener);
      item(el, 'apple').focus();
      press(item(el, 'apple'), 'Enter');
      expect(onActivate).toHaveBeenCalledWith(item(el, 'apple'));
      expect(listener.mock.results[0]!.value).toEqual({ item: item(el, 'apple'), key: 'apple' });
      expect(press(item(el, 'apple'), 'ArrowDown', { ctrlKey: true })).toBe(true); // not prevented
    });

    it('leaves non-printable keys and Space (without selection) to the page; swallows an unmatched letter', () => {
      const el = mount();
      const apple = item(el, 'apple');
      apple.focus();
      expect(press(apple, 'F2')).toBe(true);
      expect(press(apple, ' ')).toBe(true);
      expect(press(apple, 'z')).toBe(false); // no label starts with "z"
      expect(document.activeElement).toBe(apple);
    });

    it('Left on a first-level item that is not open stays put', () => {
      const el = mount();
      const grains = item(el, 'grains');
      grains.focus();
      press(grains, 'ArrowLeft');
      expect(document.activeElement).toBe(grains);
      expect(grains.getAttribute('aria-expanded')).toBe('false');
    });

    it('does not handle keys from content inside an item', () => {
      const el = mount({}, `<ul><li data-tree-item="a"><span data-tree-label>A <input></span></li>
        <li data-tree-item="b"><span data-tree-label>B</span></li></ul>`);
      const input = el.querySelector('input')!;
      expect(press(input, 'ArrowDown')).toBe(true);
      expect(press(input, 'b')).toBe(true);
    });
  });

  describe('selection', () => {
    it('has no aria-selected without selection="single"', () => {
      const el = mount();
      press(item(el, 'apple'), 'Enter');
      expect(item(el, 'apple').hasAttribute('aria-selected')).toBe(false);
      expect(el.selected).toBe('');
    });

    it('single: Enter, Space and clicks select and report it; the property does not', () => {
      const el = mount({ selection: 'single' });
      const onChange = vi.fn();
      el.onChange = onChange;
      press(item(el, 'apple'), ' ');
      expect(el.selected).toBe('apple');
      expect(item(el, 'apple').getAttribute('aria-selected')).toBe('true');
      expect(item(el, 'banana').getAttribute('aria-selected')).toBe('false');
      press(item(el, 'banana'), 'Enter');
      label(el, 'cherry').click();
      expect(onChange.mock.calls).toEqual([['apple', ['apple']], ['banana', ['banana']], ['cherry', ['cherry']]]);
      el.selected = 'fruits';
      expect(item(el, 'fruits').getAttribute('aria-selected')).toBe('true');
      expect(onChange).toHaveBeenCalledTimes(3);
    });
  });

  describe('pointer', () => {
    it('a click on the toggle toggles and focuses the item; on the label, activates', () => {
      const el = mount();
      const onActivate = vi.fn();
      el.onActivate = onActivate;
      item(el, 'vegetables').querySelector<HTMLElement>('[data-tree-toggle]')!.click();
      expect(item(el, 'vegetables').getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement).toBe(item(el, 'vegetables'));
      expect(onActivate).not.toHaveBeenCalled();
      label(el, 'carrot').click();
      expect(onActivate).toHaveBeenCalledWith(item(el, 'carrot'));
      expect(document.activeElement).toBe(item(el, 'carrot'));
    });

    it('ignores clicks outside an item\'s own label and toggle', () => {
      const el = mount({ selection: 'single' }, MARKUP.replace('>Apple<', '>Apple <em>x</em><'));
      const onActivate = vi.fn();
      el.onActivate = onActivate;
      item(el, 'fruits').click(); // the item, not its label
      group(el, 'fruits').click();
      expect(onActivate).not.toHaveBeenCalled();
      expect(el.selected).toBe('');
      label(el, 'apple').querySelector('em')!.click(); // inside the label: counts
      expect(onActivate).toHaveBeenCalledWith(item(el, 'apple'));
    });
  });

  describe('API and lazy children', () => {
    it('expand/collapse fire a11y-tree-toggle and onToggle, only on change', () => {
      const el = mount();
      const onToggle = vi.fn();
      const details: TreeToggleDetail[] = [];
      el.onToggle = onToggle;
      el.addEventListener('a11y-tree-toggle', (e) => details.push((e as CustomEvent<TreeToggleDetail>).detail));
      el.expand('vegetables');
      el.expand('vegetables');
      el.collapse(item(el, 'vegetables'));
      el.expand('apple'); // a leaf
      expect(onToggle.mock.calls).toEqual([[item(el, 'vegetables'), true], [item(el, 'vegetables'), false]]);
      expect(details.map((d) => [d.key, d.expanded])).toEqual([['vegetables', true], ['vegetables', false]]);
    });

    it('a lazy parent opens, and takes in the children rendered from onToggle', async () => {
      const el = mount();
      el.onToggle = (it, expanded) => {
        if (!expanded || it.querySelector('[data-tree-group]')) return;
        it.insertAdjacentHTML('beforeend', `<ul data-tree-group>${node('rice', 'Rice')}${node('oats', 'Oats')}</ul>`);
      };
      item(el, 'grains').focus();
      press(item(el, 'grains'), 'ArrowRight');
      await flush();
      expect(item(el, 'grains').getAttribute('aria-expanded')).toBe('true');
      expect(item(el, 'oats').getAttribute('aria-level')).toBe('2');
      expect(item(el, 'oats').getAttribute('aria-setsize')).toBe('2');
      press(item(el, 'grains'), 'ArrowRight');
      expect(document.activeElement).toBe(item(el, 'rice'));
    });

    it('expandAll/collapseAll reach every rendered parent', () => {
      const el = mount();
      el.expandAll();
      expect([...el.querySelectorAll('[aria-expanded="false"]')]).toHaveLength(0);
      el.collapseAll();
      expect([...el.querySelectorAll('[aria-expanded="true"]')]).toHaveLength(0);
    });

    it('keeps the open state of a parent re-rendered with the same key', async () => {
      const el = mount();
      el.collapse('fruits'); // the markup still says data-tree-expanded
      const fresh = document.createElement('div');
      fresh.innerHTML = node('fruits', 'Fruits', node('apple', 'Apple'), 'data-tree-expanded');
      item(el, 'fruits').replaceWith(fresh.firstElementChild!);
      await flush();
      expect(item(el, 'fruits').getAttribute('aria-expanded')).toBe('false');
      expect(group(el, 'fruits').hidden).toBe(true);
    });

    it('reveal() opens the ancestors and returns whether the item is in the tree', () => {
      const el = mount();
      expect(el.reveal('bing')).toBe(true);
      expect(item(el, 'cherry').getAttribute('aria-expanded')).toBe('true');
      expect(el.reveal('nope')).toBe(false);
    });

    it('keeps the open state of items without a key by element', async () => {
      const el = mount({}, `<ul>${node('', 'Fruits', node('apple', 'Apple'), 'data-tree-expanded')}${node('', 'Vegetables', node('carrot', 'Carrot'))}</ul>`);
      const [fruits, veg] = [...el.querySelectorAll<HTMLElement>('[role="treeitem"][aria-level="1"]')];
      expect(fruits!.getAttribute('aria-expanded')).toBe('true');
      expect(veg!.getAttribute('aria-expanded')).toBe('false');
      el.collapse(fruits!);
      el.expand(veg!);
      veg!.setAttribute('data-tree-expanded', ''); // read once only
      fruits!.setAttribute('data-tree-parent', ''); // any marker change re-syncs
      await flush();
      expect(fruits!.getAttribute('aria-expanded')).toBe('false');
      expect(veg!.getAttribute('aria-expanded')).toBe('true');
    });

    it('moves the tree role when the items move to another list, clearing the old one', async () => {
      const el = mount({ label: 'Food', selection: 'multiple' });
      const old = el.querySelector('ul')!;
      const next = document.createElement('ul');
      next.append(...old.children);
      el.append(next);
      await flush();
      expect(next.getAttribute('role')).toBe('tree');
      expect(next.getAttribute('aria-label')).toBe('Food');
      expect(next.getAttribute('aria-multiselectable')).toBe('true');
      for (const name of ['role', 'aria-label', 'aria-multiselectable']) expect(old.hasAttribute(name)).toBe(false);
      expect(old.classList.contains('a11y-tree__root')).toBe(false);
    });

    it('settles after its own writes (no observer loop)', async () => {
      const el = mount({ selection: 'single' });
      let records = 0;
      const observer = new MutationObserver((list) => (records += list.length));
      observer.observe(el, { subtree: true, attributes: true, childList: true });
      group(el, 'fruits').insertAdjacentHTML('beforeend', node('date', 'Date'));
      await flush(); // the insertion, and the sync's one round of writes
      records = 0;
      await flush();
      await flush();
      observer.disconnect();
      expect(records).toBe(0);
      expect(item(el, 'date').getAttribute('aria-posinset')).toBe('4');
    });
  });

  describe('shadow DOM', () => {
    it('works inside an open shadow root: focus, roving and removal', async () => {
      const host = document.createElement('div');
      document.body.append(host);
      const root = host.attachShadow({ mode: 'open' });
      const el = mount({}, MARKUP, root);
      item(el, 'fruits').focus();
      expect(root.activeElement).toBe(item(el, 'fruits'));
      press(item(el, 'fruits'), 'ArrowDown');
      expect(root.activeElement).toBe(item(el, 'apple'));
      el.collapse('fruits');
      expect(root.activeElement).toBe(item(el, 'fruits'));
      press(item(el, 'fruits'), 'ArrowDown');
      item(el, 'vegetables').remove();
      await flush();
      expect(root.activeElement).toBe(item(el, 'fruits'));
    });
  });
});

describe('a11y-tree selection="multiple": model', () => {
  const selectedOf = (el: Element) => [...el.querySelectorAll('[aria-selected="true"]')].map((i) => i.getAttribute('data-tree-item'));

  it('marks the tree multiselectable and every keyed item selected or not', () => {
    const el = mount({ selection: 'multiple' });
    expect(el.querySelector('ul')!.getAttribute('aria-multiselectable')).toBe('true');
    expect(item(el, 'apple').getAttribute('aria-selected')).toBe('false');
    expect(selectedOf(el)).toEqual([]);
  });

  it('reads data-tree-selected as the initial state, once per key', async () => {
    const el = mount({ selection: 'multiple' }, MARKUP.replace('data-tree-item="apple"', 'data-tree-item="apple" data-tree-selected').replace('data-tree-item="grains"', 'data-tree-item="grains" data-tree-selected'));
    expect(el.selectedKeys).toEqual(['apple', 'grains']);
    expect(selectedOf(el)).toEqual(['apple', 'grains']);
    el.selectedKeys = [];
    await flush();
    expect(selectedOf(el)).toEqual([]); // the attribute is read once, not enforced
  });

  it('selectedKeys: tree order, keeping keys that are not rendered, and setting replaces without an event', () => {
    const el = mount({ selection: 'multiple' });
    const changes: unknown[] = [];
    el.addEventListener('a11y-tree-change', (e) => changes.push(e));
    el.selectedKeys = ['grains', 'ghost', 'apple', ''];
    expect(el.selectedKeys).toEqual(['apple', 'grains', 'ghost']);
    expect(selectedOf(el)).toEqual(['apple', 'grains']);
    expect(changes).toEqual([]);
  });

  it('in single mode, selectedKeys mirrors selected', () => {
    const el = mount({ selection: 'single', selected: 'apple' });
    expect(el.selectedKeys).toEqual(['apple']);
    el.selectedKeys = ['carrot', 'apple'];
    expect(el.selected).toBe('carrot');
    expect(mount().selectedKeys).toEqual([]); // selection="none"
  });

  it('in single mode, selected = "" and selectedKeys = [] clear the selection', () => {
    const el = mount({ selection: 'single', selected: 'apple' });
    el.selected = '';
    expect(el.hasAttribute('selected')).toBe(false);
    el.selected = 'banana';
    el.selectedKeys = [];
    expect(el.selected).toBe('');
    expect(el.selectedKeys).toEqual([]);
    expect(item(el, 'banana').getAttribute('aria-selected')).toBe('false');
  });

  it('switching from single to multiple keeps the selected item, and back to none drops the states', async () => {
    const el = mount({ selection: 'single', selected: 'banana' });
    el.selection = 'multiple';
    await flush();
    expect(el.selectedKeys).toEqual(['banana']);
    expect(el.querySelector('ul')!.getAttribute('aria-multiselectable')).toBe('true');
    el.selection = 'none';
    await flush();
    expect(el.querySelector('ul')!.hasAttribute('aria-multiselectable')).toBe(false);
    expect(el.querySelectorAll('[aria-selected]')).toHaveLength(0);
  });

  it('puts the Tab stop on the first visible selected item', () => {
    const el = mount({ selection: 'multiple' }, MARKUP.replace('data-tree-item="carrot"', 'data-tree-item="carrot" data-tree-selected').replace('data-tree-item="banana"', 'data-tree-item="banana" data-tree-selected'));
    expect(tabStops(el)).toEqual(['banana']); // carrot is in a closed group
  });

  it('settles after its own writes (no observer loop)', async () => {
    const el = mount({ selection: 'multiple' });
    el.selectedKeys = ['apple'];
    let records = 0;
    const observer = new MutationObserver((list) => (records += list.length));
    observer.observe(el, { subtree: true, attributes: true, childList: true });
    group(el, 'fruits').insertAdjacentHTML('beforeend', node('date', 'Date', '', 'data-tree-selected'));
    await flush();
    records = 0;
    await flush();
    await flush();
    observer.disconnect();
    expect(records).toBe(0);
    expect(el.selectedKeys).toEqual(['apple', 'date']);
  });
});

describe('a11y-tree selection="multiple": toggle', () => {
  it('Space and clicks toggle items, reporting the item and every selected key', () => {
    const el = mount({ selection: 'multiple' });
    const onChange = vi.fn();
    const details: unknown[] = [];
    el.onChange = onChange;
    el.addEventListener('a11y-tree-change', (e) => details.push((e as CustomEvent).detail.selected));
    press(item(el, 'fruits'), ' ');
    item(el, 'grains').querySelector<HTMLElement>('[data-tree-label]')!.click();
    press(item(el, 'fruits'), ' ');
    expect(onChange.mock.calls).toEqual([['fruits', ['fruits']], ['grains', ['fruits', 'grains']], ['fruits', ['grains']]]);
    expect(details).toEqual([['fruits'], ['fruits', 'grains'], ['grains']]);
    expect(item(el, 'fruits').getAttribute('aria-selected')).toBe('false');
    expect(item(el, 'grains').getAttribute('aria-selected')).toBe('true');
  });

  it('announces each toggle by the item\'s label (VoiceOver skips the aria-selected change)', () => {
    vi.useFakeTimers();
    const el = mount({ selection: 'multiple' });
    const said = () => {
      vi.advanceTimersByTime(100);
      return (document.querySelector('.a11y-live-announcer[role="status"]')?.textContent ?? '').replace(/\u00a0/g, '');
    };
    press(item(el, 'fruits'), ' ');
    expect(said()).toBe('Fruits selected');
    vi.advanceTimersByTime(5000);
    label(el, 'fruits').click();
    expect(said()).toBe('Fruits deselected');
  });

  it('an item without a label is announced, and found by typeahead, by its own text', () => {
    vi.useFakeTimers();
    const el = mount({ selection: 'multiple' }, `<ul>${node('a', 'Apple')}<li data-tree-item="k">Kiwi</li></ul>`);
    item(el, 'a').focus();
    press(item(el, 'a'), 'k');
    expect(document.activeElement).toBe(item(el, 'k'));
    press(item(el, 'k'), ' ');
    vi.advanceTimersByTime(100);
    expect(document.querySelector('.a11y-live-announcer[role="status"]')?.textContent?.replace(/\u00a0/g, '')).toBe('Kiwi selected');
  });

  it('a Ctrl/Cmd+click toggles too, and a click still activates', () => {
    const el = mount({ selection: 'multiple' });
    const activated: string[] = [];
    el.onActivate = (i) => activated.push(i.dataset.treeItem!);
    item(el, 'fruits').querySelector('[data-tree-label]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
    item(el, 'grains').querySelector('[data-tree-label]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    expect(el.selectedKeys).toEqual(['fruits', 'grains']);
    expect(activated).toEqual(['fruits', 'grains']);
  });

  it('Enter activates without changing the selection; the toggle click does not toggle', () => {
    const el = mount({ selection: 'multiple' });
    const activated: string[] = [];
    el.onActivate = (i) => activated.push(i.dataset.treeItem!);
    press(item(el, 'fruits'), 'Enter');
    expect(activated).toEqual(['fruits']);
    expect(el.selectedKeys).toEqual([]);
    item(el, 'fruits').querySelector<HTMLElement>('[data-tree-toggle]')!.click();
    expect(el.selectedKeys).toEqual([]);
  });

  it('items without a key are not selectable', () => {
    const el = mount({ selection: 'multiple' }, '<ul><li data-tree-item><span data-tree-label>Loose</span></li><li data-tree-item="k"><span data-tree-label>Keyed</span></li></ul>');
    const loose = el.querySelector<HTMLElement>('li')!;
    expect(loose.hasAttribute('aria-selected')).toBe(false);
    press(loose, ' ');
    expect(el.selectedKeys).toEqual([]);
  });
});

describe('a11y-tree selection="multiple": ranges and select all', () => {
  // Visible in MARKUP: fruits, apple, banana, cherry, vegetables, grains (bing and carrot are in closed groups).
  const announcedText = () => {
    vi.advanceTimersByTime(100);
    return (document.querySelector('.a11y-live-announcer[role="status"]')?.textContent ?? '').replace(/\u00a0/g, ''); // announce()'s repeat marker
  };

  it('Shift+Space selects from the last toggled item, keeping what was selected', () => {
    vi.useFakeTimers();
    const el = mount({ selection: 'multiple' });
    el.selectedKeys = ['grains'];
    press(item(el, 'apple'), ' '); // the anchor ("Apple selected")
    vi.advanceTimersByTime(1000);
    press(item(el, 'cherry'), ' ', { shiftKey: true });
    expect(el.selectedKeys).toEqual(['apple', 'banana', 'cherry', 'grains']);
    expect(announcedText()).toBe('4 selected');
    press(item(el, 'fruits'), ' ', { shiftKey: true }); // upwards, from the same anchor
    expect(el.selectedKeys).toEqual(['fruits', 'apple', 'banana', 'cherry', 'grains']);
  });

  it('without an anchor, Shift+Space selects just the item', () => {
    const el = mount({ selection: 'multiple' });
    press(item(el, 'banana'), ' ', { shiftKey: true });
    expect(el.selectedKeys).toEqual(['banana']);
  });

  it('a Shift+click selects a range without activating its end', () => {
    const el = mount({ selection: 'multiple' });
    const activated: string[] = [];
    el.onActivate = (i) => activated.push(i.dataset.treeItem!);
    label(el, 'banana').click(); // the anchor (activates)
    label(el, 'vegetables').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    expect(el.selectedKeys).toEqual(['banana', 'cherry', 'vegetables']);
    expect(activated).toEqual(['banana']);
  });

  it('Shift+arrows move focus and select the item left and the one reached', () => {
    const el = mount({ selection: 'multiple' });
    item(el, 'apple').focus();
    press(item(el, 'apple'), 'ArrowDown', { shiftKey: true });
    expect(document.activeElement).toBe(item(el, 'banana'));
    expect(el.selectedKeys).toEqual(['apple', 'banana']);
    press(item(el, 'banana'), 'ArrowUp', { shiftKey: true });
    press(item(el, 'apple'), 'ArrowUp', { shiftKey: true });
    expect(document.activeElement).toBe(item(el, 'fruits'));
    expect(el.selectedKeys).toEqual(['fruits', 'apple', 'banana']);
    const changes: unknown[] = [];
    el.addEventListener('a11y-tree-change', (e) => changes.push(e));
    press(item(el, 'fruits'), 'ArrowUp', { shiftKey: true }); // the first item: nothing to reach
    expect(changes).toEqual([]);
  });

  it('other Shift keys keep their plain meaning: Shift+Right opens, Shift+letter types ahead', () => {
    const el = mount({ selection: 'multiple' });
    const veg = item(el, 'vegetables');
    veg.focus();
    expect(press(veg, 'ArrowRight', { shiftKey: true })).toBe(false);
    expect(veg.getAttribute('aria-expanded')).toBe('true');
    press(veg, 'G', { shiftKey: true });
    expect(document.activeElement).toBe(item(el, 'grains'));
    expect(el.selectedKeys).toEqual([]);
  });

  it('plain arrows move focus without selecting', () => {
    const el = mount({ selection: 'multiple' });
    press(item(el, 'apple'), 'ArrowDown');
    expect(document.activeElement).toBe(item(el, 'banana'));
    expect(el.selectedKeys).toEqual([]);
  });

  it('Ctrl+Shift+Home/End select to the first or last visible item and move focus there', () => {
    vi.useFakeTimers();
    const el = mount({ selection: 'multiple' });
    press(item(el, 'cherry'), 'End', { shiftKey: true, ctrlKey: true });
    expect(el.selectedKeys).toEqual(['cherry', 'vegetables', 'grains']);
    expect(document.activeElement).toBe(item(el, 'grains'));
    expect(announcedText()).toBe('3 selected');
    press(item(el, 'banana'), 'Home', { shiftKey: true, metaKey: true });
    expect(el.selectedKeys).toEqual(['fruits', 'apple', 'banana', 'cherry', 'vegetables', 'grains']);
    expect(document.activeElement).toBe(item(el, 'fruits'));
  });

  it('Ctrl/Cmd+A selects every visible item with a key', () => {
    vi.useFakeTimers();
    const el = mount({ selection: 'multiple' }, MARKUP.replace('data-tree-item="banana"', 'data-tree-item=""'));
    const changes: unknown[] = [];
    el.addEventListener('a11y-tree-change', (e) => changes.push(e));
    const event = new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true, cancelable: true });
    item(el, 'apple').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(el.selectedKeys).toEqual(['fruits', 'apple', 'cherry', 'vegetables', 'grains']);
    expect(announcedText()).toBe('5 selected');
    expect(changes).toHaveLength(1);
  });

  it('Ctrl/Cmd+A again, with every visible item selected, unselects every key, hidden ones too', () => {
    vi.useFakeTimers();
    const el = mount({ selection: 'multiple' });
    el.selectedKeys = ['carrot']; // in a closed group
    const changes: CustomEvent[] = [];
    el.addEventListener('a11y-tree-change', (e) => changes.push(e as CustomEvent));
    press(item(el, 'apple'), 'a', { ctrlKey: true });
    expect(el.selectedKeys).toEqual(['fruits', 'apple', 'banana', 'cherry', 'vegetables', 'carrot', 'grains']);
    vi.advanceTimersByTime(1000);
    press(item(el, 'apple'), 'A', { metaKey: true });
    expect(el.selectedKeys).toEqual([]);
    expect(item(el, 'apple').getAttribute('aria-selected')).toBe('false');
    expect(announcedText()).toBe('0 selected');
    expect(changes).toHaveLength(2);
    expect(changes[1]!.detail).toMatchObject({ key: 'apple', selected: [] });
    // The anchor is gone: Shift+Space now selects just the item.
    press(item(el, 'cherry'), ' ', { shiftKey: true });
    expect(el.selectedKeys).toEqual(['cherry']);
  });

  it('Ctrl/Cmd+A with some visible items unselected adds them, keeping the rest', () => {
    const el = mount({ selection: 'multiple' });
    el.selectedKeys = ['apple', 'carrot'];
    press(item(el, 'apple'), 'a', { ctrlKey: true });
    expect(el.selectedKeys).toEqual(['fruits', 'apple', 'banana', 'cherry', 'vegetables', 'carrot', 'grains']);
  });

  it('outside multiple mode, Ctrl/Cmd keys are left to the page', () => {
    const el = mount({ selection: 'single' });
    const event = new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true });
    item(el, 'apple').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    const end = new KeyboardEvent('keydown', { key: 'End', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true });
    item(el, 'apple').dispatchEvent(end);
    expect(end.defaultPrevented).toBe(false);
    expect(el.selected).toBe('');
  });
});

describe('a11y-tree selection="multiple": re-renders and hidden items', () => {
  it('keeps the selection when the consumer re-renders every item with the same keys', async () => {
    const el = mount({ selection: 'multiple' });
    el.selectedKeys = ['apple', 'vegetables'];
    el.innerHTML = MARKUP;
    await flush();
    expect(el.selectedKeys).toEqual(['apple', 'vegetables']);
    expect(item(el, 'apple').getAttribute('aria-selected')).toBe('true');
  });

  it('keeps selected children through collapse and expand, and through children removed while closed', async () => {
    const el = mount({ selection: 'multiple' });
    press(item(el, 'banana'), ' ');
    el.collapse('fruits');
    await flush();
    expect(el.selectedKeys).toEqual(['banana']); // hidden, still selected
    group(el, 'fruits').remove(); // a lazy tree drops closed children
    await flush();
    expect(el.selectedKeys).toEqual(['banana']); // kept, not rendered
    item(el, 'fruits').insertAdjacentHTML('beforeend', `<ul data-tree-group>${node('apple', 'Apple')}${node('banana', 'Banana')}</ul>`);
    el.expand('fruits');
    await flush();
    expect(item(el, 'banana').getAttribute('aria-selected')).toBe('true');
    expect(item(el, 'apple').getAttribute('aria-selected')).toBe('false');
  });

  it('a toggle keeps hidden selected items; selectedKeys = [] clears everything', async () => {
    const el = mount({ selection: 'multiple' });
    el.selectedKeys = ['carrot']; // in a closed group
    press(item(el, 'grains'), ' ');
    expect(el.selectedKeys).toEqual(['carrot', 'grains']);
    el.selectedKeys = [];
    await flush();
    expect(el.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    expect(el.selectedKeys).toEqual([]);
  });
});
