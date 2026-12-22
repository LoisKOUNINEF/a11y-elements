import { afterEach, describe, expect, it, vi } from 'vitest';
import './define.js';
import '../drawer/define.js';
import '../popover/define.js';
import '../dropdown/define.js';
import { dismissAllOverlays, removeOverlaysWithin } from '../../core/overlay-registry.js';
import { resetStrings, setStrings } from '../../core/strings.js';
import type { FloatingElement } from './floating.element.js';

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.classList.remove('a11y-no-scroll');
  resetStrings();
});

function mount(attrs: Record<string, string> = {}, content = '<button>Menu</button>'): FloatingElement {
  const el = document.createElement('a11y-floating');
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.innerHTML = content;
  document.body.appendChild(el);
  return el;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const stackOf = (el: HTMLElement): HTMLElement => el.parentElement!;

describe('a11y-floating — placement', () => {
  it('moves into a bottom-right stack by default', () => {
    const el = mount();
    expect(stackOf(el).classList.contains('a11y-floating-stack')).toBe(true);
    expect(stackOf(el).dataset.position).toBe('bottom-right');
    expect(el.position).toBe('bottom-right');
  });

  it('falls back to bottom-right for an invalid position', () => {
    const el = mount({ position: 'middle' });
    expect(stackOf(el).dataset.position).toBe('bottom-right');
  });

  it('shares one stack per position and removes it once empty', () => {
    const a = mount({ position: 'top-left' });
    const b = mount({ position: 'top-left' });
    expect(stackOf(a)).toBe(stackOf(b));
    expect(document.querySelectorAll('.a11y-floating-stack')).toHaveLength(1);
    a.remove();
    expect(document.querySelectorAll('.a11y-floating-stack')).toHaveLength(1);
    b.remove();
    expect(document.querySelectorAll('.a11y-floating-stack')).toHaveLength(0);
  });

  it('moves to another stack when position changes', () => {
    const el = mount();
    el.position = 'top';
    expect(stackOf(el).dataset.position).toBe('top');
    expect(document.querySelector('.a11y-floating-stack[data-position="bottom-right"]')).toBeNull();
  });

  it('is removed by removeOverlaysWithin() on the subtree it was authored in', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const el = document.createElement('a11y-floating');
    host.appendChild(el);
    expect(el.parentElement).not.toBe(host);
    host.remove();
    expect(removeOverlaysWithin(host)).toBe(1);
    expect(el.isConnected).toBe(false);
    expect(document.querySelector('.a11y-floating-stack')).toBeNull();
  });

  it('is not closed by dismissAllOverlays()', () => {
    const el = mount();
    dismissAllOverlays();
    expect(el.hidden).toBe(false);
    expect(el.isConnected).toBe(true);
  });
});

describe('a11y-floating — host role', () => {
  it('is a named region with a label', () => {
    const el = mount({ label: 'What’s new' }, '<p>Dark mode!</p>');
    expect(el.getAttribute('role')).toBe('region');
    expect(el.getAttribute('aria-label')).toBe('What’s new');
  });

  it('is a status live region with announce', () => {
    const el = mount({ announce: '' }, '<p>Saved</p>');
    expect(el.getAttribute('role')).toBe('status');
  });

  it('leaves a role the consumer authored alone', () => {
    const el = mount({ role: 'complementary', label: 'Tips' });
    expect(el.getAttribute('role')).toBe('complementary');
  });

  it('follows label and announce changes, and gives up only a role it set', () => {
    const el = mount({}, '<p>Hi</p>');
    expect(el.hasAttribute('role')).toBe(false);
    el.setAttribute('label', 'Tips');
    expect(el.getAttribute('role')).toBe('region');
    expect(el.getAttribute('aria-label')).toBe('Tips');
    el.setAttribute('announce', '');
    expect(el.getAttribute('role')).toBe('status');
    el.removeAttribute('label');
    expect(el.getAttribute('role')).toBe('status');
    expect(el.hasAttribute('aria-label')).toBe(false);
    el.removeAttribute('announce');
    expect(el.hasAttribute('role')).toBe(false);

    const authored = mount({ role: 'note' }, '<p>Hi</p>');
    authored.setAttribute('announce', '');
    authored.removeAttribute('announce');
    expect(authored.getAttribute('role')).toBe('note');
  });
});

describe('a11y-floating — controls mode', () => {
  function mountDrawer(): HTMLElement & { open: boolean } {
    const drawer = document.createElement('a11y-drawer') as HTMLElement & { open: boolean };
    drawer.id = 'nav';
    drawer.innerHTML = '<h2>Nav</h2><button>Link</button>';
    document.body.appendChild(drawer);
    return drawer;
  }

  it('wires ARIA on the trigger and toggles the target', async () => {
    const drawer = mountDrawer();
    const el = mount({ controls: 'nav' });
    const trigger = el.querySelector('button')!;
    expect(trigger.getAttribute('aria-controls')).toBe('nav');
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.click();
    expect(drawer.open).toBe(true);
    await flush();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps aria-expanded in sync when the target closes itself', async () => {
    const drawer = mountDrawer();
    const el = mount({ controls: 'nav' });
    const trigger = el.querySelector('button')!;
    trigger.click();
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(drawer.open).toBe(false);
    await flush();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('prefers a [data-floating-trigger] child', () => {
    mountDrawer();
    const el = mount({ controls: 'nav' }, '<button>Other</button><button data-floating-trigger>Menu</button>');
    expect(el.querySelector('[data-floating-trigger]')!.getAttribute('aria-controls')).toBe('nav');
  });

  it('removes trigger ARIA on disconnect', () => {
    mountDrawer();
    const el = mount({ controls: 'nav' });
    const trigger = el.querySelector('button')!;
    el.remove();
    expect(trigger.hasAttribute('aria-controls')).toBe(false);
    expect(trigger.hasAttribute('aria-expanded')).toBe(false);
  });

  it('anchors an anchorless popover to the trigger', () => {
    const popover = document.createElement('a11y-popover') as HTMLElement & { anchorElement: HTMLElement | null };
    popover.id = 'info';
    popover.setAttribute('interactive', '');
    document.body.appendChild(popover);
    const el = mount({ controls: 'info' });
    const trigger = el.querySelector('button')!;
    expect(popover.anchorElement).toBe(trigger);
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    el.remove();
    expect(popover.anchorElement).toBeNull();
  });

  it('gives a target without an id one, and a non-interactive popover no aria-haspopup', () => {
    const popover = document.createElement('a11y-popover');
    document.body.appendChild(popover);
    const el = mount();
    el.controlsElement = popover;
    const trigger = el.querySelector('button')!;
    expect(popover.id).toMatch(/^a11y-floating-target/);
    expect(trigger.getAttribute('aria-controls')).toBe(popover.id);
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
  });

  it('controlsElement wins over controls, and setting it to null goes back to the attribute', () => {
    const drawer = mountDrawer();
    const other = document.createElement('a11y-drawer');
    other.id = 'other';
    document.body.appendChild(other);
    const el = mount({ controls: 'nav' });
    const trigger = el.querySelector('button')!;
    el.controlsElement = other;
    expect(el.controlsElement).toBe(other);
    expect(trigger.getAttribute('aria-controls')).toBe('other');
    el.controlsElement = null;
    expect(el.controlsElement).toBe(drawer);
    expect(trigger.getAttribute('aria-controls')).toBe('nav');
  });

  it('switches targets when controls changes, unbinding the old one', () => {
    const drawer = mountDrawer();
    const other = document.createElement('a11y-drawer') as HTMLElement & { open: boolean };
    other.id = 'other';
    document.body.appendChild(other);
    const el = mount({ controls: 'nav' });
    const trigger = el.querySelector('button')!;
    el.setAttribute('controls', 'other');
    expect(trigger.getAttribute('aria-controls')).toBe('other');
    trigger.click();
    expect(other.open).toBe(true);
    expect(drawer.open).toBe(false);
  });

  it('leaves an anchorless dropdown to wire the trigger itself: one click opens it once', () => {
    const dropdown = document.createElement('a11y-dropdown') as HTMLElement & { open: boolean; anchorElement: HTMLElement | null };
    dropdown.id = 'menu';
    dropdown.innerHTML = '<button>One</button>';
    document.body.appendChild(dropdown);
    const el = mount({ controls: 'menu' });
    const trigger = el.querySelector('button')!;
    expect(dropdown.anchorElement).toBe(trigger);
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu'); // the dropdown's own
    trigger.click();
    expect(dropdown.open).toBe(true);
    el.remove();
    expect(dropdown.anchorElement).toBeNull();
  });

  it('wires a target rendered after it, as a framework mounting it later would', async () => {
    const el = mount({ controls: 'nav' });
    const trigger = el.querySelector('button')!;
    expect(trigger.hasAttribute('aria-controls')).toBe(false);
    const drawer = mountDrawer();
    await flush();
    expect(trigger.getAttribute('aria-controls')).toBe('nav');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click();
    expect(drawer.open).toBe(true);
  });

  it('follows a target replaced by a new element with the same id, and unwires when it goes', async () => {
    const first = mountDrawer();
    const el = mount({ controls: 'nav' });
    const trigger = el.querySelector('button')!;
    first.remove();
    await flush();
    expect(trigger.hasAttribute('aria-controls')).toBe(false);
    const second = mountDrawer();
    await flush();
    expect(trigger.getAttribute('aria-controls')).toBe('nav');
    trigger.click();
    expect(second.open).toBe(true);
    expect(first.open).toBe(false);
  });

  it('follows a trigger re-rendered inside it', async () => {
    const drawer = mountDrawer();
    const el = mount({ controls: 'nav' });
    const old = el.querySelector('button')!;
    el.innerHTML = '<button>Menu</button>';
    await flush();
    const trigger = el.querySelector('button')!;
    expect(trigger.getAttribute('aria-controls')).toBe('nav');
    expect(old.hasAttribute('aria-controls')).toBe(false);
    trigger.click();
    expect(drawer.open).toBe(true);
  });

  it('stops following once it leaves controls mode or the page', async () => {
    const el = mount({ controls: 'nav' });
    el.setAttribute('expandable', '');
    el.removeAttribute('controls'); // controls wins over expandable
    mountDrawer();
    await flush();
    expect(document.querySelector('[aria-controls="nav"]')).toBeNull();

    document.getElementById('nav')!.remove();
    const other = mount({ controls: 'nav' });
    const trigger = other.querySelector('button')!;
    other.remove();
    mountDrawer();
    await flush();
    expect(trigger.hasAttribute('aria-controls')).toBe(false);
  });

  it('does nothing without a target or a trigger', () => {
    const el = mount({ controls: 'missing' });
    expect(el.querySelector('button')!.hasAttribute('aria-controls')).toBe(false);
    mountDrawer();
    const empty = mount({ controls: 'nav' }, '<p>No button</p>');
    expect(empty.querySelector('[aria-controls]')).toBeNull();
  });
});

describe('a11y-floating — expandable mode', () => {
  function mountExpandable(attrs: Record<string, string> = {}): FloatingElement {
    return mount({ expandable: '', label: 'Help', ...attrs }, '<h2>Need help?</h2><a href="#faq">FAQ</a>');
  }

  it('generates a launcher and a hidden, named panel', () => {
    const el = mountExpandable();
    const launcher = el.querySelector<HTMLButtonElement>('.a11y-floating-launcher')!;
    const panel = el.querySelector<HTMLElement>('.a11y-floating-panel')!;
    expect(launcher.textContent).toBe('Help');
    expect(launcher.getAttribute('aria-controls')).toBe(panel.id);
    expect(launcher.getAttribute('aria-haspopup')).toBe('dialog');
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.getAttribute('aria-labelledby')).toBe(el.querySelector('h2')!.id);
    expect(el.hasAttribute('role')).toBe(false);
  });

  it('expands, focuses the first content control, and collapses on Escape back to the launcher', () => {
    const el = mountExpandable();
    const launcher = el.querySelector<HTMLButtonElement>('.a11y-floating-launcher')!;
    const panel = el.querySelector<HTMLElement>('.a11y-floating-panel')!;
    const expand = vi.fn();
    el.addEventListener('a11y-floating-expand', expand);

    launcher.click();
    expect(el.expanded).toBe(true);
    expect(panel.hidden).toBe(false);
    expect(launcher.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(el.querySelector('a'));
    expect(expand).toHaveBeenCalledOnce();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.expanded).toBe(false);
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(launcher);
  });

  it('collapses on an outside click', async () => {
    const el = mountExpandable();
    el.expand();
    await flush();
    document.body.click();
    expect(el.expanded).toBe(false);
  });

  it('does not collapse on a click inside', async () => {
    const el = mountExpandable();
    el.expand();
    await flush();
    el.querySelector('h2')!.click();
    expect(el.expanded).toBe(true);
  });

  it('collapses via its close button', () => {
    const el = mountExpandable();
    el.expand();
    const close = el.querySelector<HTMLButtonElement>('.a11y-floating-panel-close')!;
    expect(close.getAttribute('aria-label')).toBe('Close dialog');
    close.click();
    expect(el.expanded).toBe(false);
  });

  it('is collapsed — not hidden — by dismissAllOverlays()', () => {
    const el = mountExpandable();
    el.expand();
    dismissAllOverlays();
    expect(el.expanded).toBe(false);
    expect(el.hidden).toBe(false);
  });

  it('uses a [data-floating-trigger] child as the launcher', () => {
    const el = mount({ expandable: '' }, '<button data-floating-trigger aria-label="Chat">💬</button><p>Hi</p>');
    const launcher = el.querySelector('[data-floating-trigger]')!;
    expect(el.querySelector('.a11y-floating-launcher')).toBeNull();
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.a11y-floating-panel')!.contains(el.querySelector('p'))).toBe(true);
  });

  it('starts expanded with the expanded attribute', () => {
    const el = mountExpandable({ expanded: '' });
    expect(el.querySelector<HTMLElement>('.a11y-floating-panel')!.hidden).toBe(false);
  });

  it('unwraps the panel when expandable is removed', () => {
    const el = mountExpandable();
    el.removeAttribute('expandable');
    expect(el.querySelector('.a11y-floating-panel')).toBeNull();
    expect(el.querySelector('.a11y-floating-launcher')).toBeNull();
    expect(el.querySelector('h2')!.parentElement).toBe(el);
  });

  it('keeps a consumer launcher, without its ARIA, when expandable is removed while expanded', () => {
    const el = mount({ expandable: '', expanded: '' }, '<button data-floating-trigger>Chat</button><p>Hi</p>');
    const launcher = el.querySelector('[data-floating-trigger]')!;
    el.removeAttribute('expandable');
    expect(el.expanded).toBe(false);
    expect(launcher.isConnected).toBe(true);
    for (const name of ['aria-controls', 'aria-haspopup', 'aria-expanded']) expect(launcher.hasAttribute(name)).toBe(false);
    expect(el.querySelector('p')!.parentElement).toBe(el);
    expect(el.querySelector('.a11y-floating-panel-close')).toBeNull();
  });

  it('switching to controls mode turns the panel back into content', () => {
    const drawer = document.createElement('a11y-drawer');
    drawer.id = 'nav';
    document.body.appendChild(drawer);
    const el = mount({ expandable: '' }, '<button>Menu</button><p>Hi</p>');
    expect(el.querySelector('.a11y-floating-panel')).not.toBeNull();
    el.setAttribute('controls', 'nav');
    expect(el.querySelector('.a11y-floating-panel')).toBeNull();
    expect(el.querySelector('button:not(.a11y-floating-launcher)')!.getAttribute('aria-controls')).toBe('nav');
  });

  it('relabels the generated launcher and the panel when label or panel-label change', () => {
    const el = mount({ expandable: '' }, '<p>No heading</p>');
    const launcher = el.querySelector('.a11y-floating-launcher')!;
    const panel = el.querySelector<HTMLElement>('.a11y-floating-panel')!;
    expect(launcher.textContent).toBe('');
    expect(panel.hasAttribute('aria-label')).toBe(false);
    el.setAttribute('label', 'Help');
    expect(launcher.textContent).toBe('Help');
    expect(panel.getAttribute('aria-label')).toBe('Help');
    el.setAttribute('panel-label', 'Help panel');
    expect(panel.getAttribute('aria-label')).toBe('Help panel');
    expect(el.hasAttribute('role')).toBe(false); // expandable: no region
  });

  it('names the launcher from the heading without a label', () => {
    const el = mount({ expandable: '' }, '<h2> Need help? </h2>');
    expect(el.querySelector('.a11y-floating-launcher')!.textContent).toBe('Need help?');
  });

  it('renames the close button from close-label', () => {
    const el = mountExpandable();
    el.setAttribute('close-label', 'Hide help');
    expect(el.querySelector('.a11y-floating-panel-close')!.getAttribute('aria-label')).toBe('Hide help');
  });

  it('skips controls Tab cannot reach when it focuses the first one: hidden, inert, disabled, negative tabindex', () => {
    const el = mount(
      { expandable: '', label: 'Tip' },
      `<div hidden><button>Hidden</button></div><div inert><button>Inert</button></div>
       <fieldset disabled><button>Off</button></fieldset><button tabindex="-2">Out</button><button id="real">Real</button>`,
    );
    el.expand();
    expect(document.activeElement).toBe(el.querySelector('#real'));
  });

  it('focuses the close button when the panel has nothing else to focus', () => {
    const el = mount({ expandable: '', label: 'Tip' }, '<p>Just text</p>');
    el.expand();
    expect(document.activeElement).toBe(el.querySelector('.a11y-floating-panel-close'));
  });

  it('with trap-focus, read on the next expand, Escape collapses through the trap', () => {
    const el = mountExpandable();
    el.setAttribute('trap-focus', '');
    el.expand();
    const link = el.querySelector('a')!;
    expect(document.activeElement).toBe(link);
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(el.expanded).toBe(false);
    expect(document.activeElement).toBe(el.querySelector('.a11y-floating-launcher'));
  });

  it('leaves Escape alone when focus is elsewhere on the page or it was already handled', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    const el = mountExpandable();
    el.expand();
    const handled = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    handled.preventDefault();
    document.dispatchEvent(handled);
    expect(el.expanded).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(el.expanded).toBe(true);
    outside.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.expanded).toBe(true);
  });

  it('collapses when removed while expanded, without moving focus', () => {
    const el = mountExpandable();
    el.expand();
    const onClose = vi.fn();
    el.onClose = onClose;
    el.remove();
    expect(el.expanded).toBe(false);
    expect(onClose).toHaveBeenCalledWith('collapse');
  });

  it('keeps a click listener on <html> while expanded, so WebKit fires click for a tap on empty space', () => {
    const add = vi.spyOn(document.documentElement, 'addEventListener');
    const remove = vi.spyOn(document.documentElement, 'removeEventListener');
    const clickListeners = (spy: typeof add) => spy.mock.calls.filter(([type]) => type === 'click').map(([, fn]) => fn);
    try {
      const first = mountExpandable();
      const second = mountExpandable();
      first.expand();
      second.expand();
      const [firstFn, secondFn] = clickListeners(add);
      expect(clickListeners(add)).toHaveLength(2);
      expect(firstFn).not.toBe(secondFn); // one each: collapsing one leaves the other's in place
      first.collapse();
      expect(clickListeners(remove)).toEqual([firstFn]);
      second.collapse();
      expect(clickListeners(remove)).toEqual([firstFn, secondFn]);
    } finally {
      add.mockRestore();
      remove.mockRestore();
    }
  });

  describe('with a dropdown opened from the panel', () => {
    type Openable = HTMLElement & { open: boolean };
    function mountWithDropdown(): { el: FloatingElement; dropdown: Openable } {
      const el = mount(
        { expandable: '', label: 'Help' },
        `<h2>Help</h2><button id="d-trigger">Actions</button>
         <a11y-dropdown id="d" anchor="d-trigger"><button role="menuitem">Edit</button></a11y-dropdown>`,
      );
      return { el, dropdown: document.getElementById('d') as Openable };
    }

    it('a click on one of its items does not collapse the panel', () => {
      vi.useFakeTimers();
      try {
        const { el, dropdown } = mountWithDropdown();
        el.expand();
        vi.advanceTimersByTime(0); // the outside-click listener is bound on the next tick
        dropdown.open = true;
        vi.advanceTimersByTime(0);
        dropdown.querySelector<HTMLElement>('[role="menuitem"]')!.click();
        expect(dropdown.open).toBe(false);
        expect(el.expanded).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('Escape closes the dropdown first, then the panel', () => {
      const { el, dropdown } = mountWithDropdown();
      el.expand();
      dropdown.open = true;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      expect(dropdown.open).toBe(false);
      expect(el.expanded).toBe(true);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      expect(el.expanded).toBe(false);
    });
  });

  it('collapses on a click outside even when the page stops its propagation, like the browser light dismiss', async () => {
    const outside = document.createElement('button');
    outside.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(outside);
    const el = mountExpandable();
    el.expand();
    await flush();
    outside.click();
    expect(el.expanded).toBe(false);
  });

  it('expanding again before the panel finished hiding keeps it shown', () => {
    const el = mountExpandable();
    const panel = el.querySelector<HTMLElement>('.a11y-floating-panel')!;
    panel.style.transition = 'opacity 1s';
    el.expand();
    el.collapse();
    el.expand();
    expect(panel.hidden).toBe(false);
    expect(el.expand()).toBeUndefined(); // already expanded: no-op
  });
});

describe('a11y-floating — dismissible', () => {
  it('adds a translatable dismiss button', () => {
    const el = mount({ dismissible: '' }, '<p>Hi</p>');
    const btn = el.querySelector('.a11y-floating-dismiss')!;
    expect(btn.getAttribute('aria-label')).toBe('Dismiss');
    setStrings({ dismiss: 'Fermer' });
    expect(btn.getAttribute('aria-label')).toBe('Fermer');
    el.setAttribute('dismiss-label', 'Hide tip');
    expect(btn.getAttribute('aria-label')).toBe('Hide tip');
  });

  it('hides on dismiss and shows again with show()', () => {
    const el = mount({ dismissible: '' }, '<p>Hi</p>');
    const onClose = vi.fn();
    el.onClose = onClose;
    el.querySelector<HTMLButtonElement>('.a11y-floating-dismiss')!.click();
    expect(el.hidden).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledWith('dismiss');
    el.show();
    expect(el.hidden).toBe(false);
  });

  it('reports collapse, then dismiss, when dismissed while expanded', () => {
    const el = mount({ expandable: '', label: 'Help', dismissible: '' }, '<p>Hi</p>');
    const onClose = vi.fn();
    el.onClose = onClose;
    el.expand();
    el.dismiss();
    expect(onClose.mock.calls).toEqual([['collapse'], ['dismiss']]);
  });

  it('can be cancelled', () => {
    const el = mount({ dismissible: '' }, '<p>Hi</p>');
    el.addEventListener('a11y-floating-dismiss', (e) => e.preventDefault());
    el.dismiss();
    expect(el.hidden).toBe(false);
  });

  it('adds and removes the dismiss button with dismissible', () => {
    const el = mount({}, '<p>Hi</p>');
    el.setAttribute('dismissible', '');
    expect(el.querySelector('.a11y-floating-dismiss')).not.toBeNull();
    el.removeAttribute('dismissible');
    expect(el.querySelector('.a11y-floating-dismiss')).toBeNull();
  });

  it('dismiss() does nothing when already hidden', () => {
    const el = mount({ dismissible: '' }, '<p>Hi</p>');
    const listener = vi.fn();
    el.addEventListener('a11y-floating-dismiss', listener);
    el.hidden = true;
    el.dismiss();
    expect(listener).not.toHaveBeenCalled();
  });

  it('blurs rather than focusing a removed origin', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    const el = mount({ dismissible: '' }, '<p>Hi</p>');
    outside.focus();
    const btn = el.querySelector<HTMLButtonElement>('.a11y-floating-dismiss')!;
    btn.focus();
    outside.remove();
    btn.click();
    expect(document.activeElement).toBe(document.body);
  });

  it('returns focus to where it came from', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    const el = mount({ dismissible: '' }, '<p>Hi</p>');
    outside.focus();
    const btn = el.querySelector<HTMLButtonElement>('.a11y-floating-dismiss')!;
    btn.focus();
    btn.click();
    expect(document.activeElement).toBe(outside);
  });
});

describe('a11y-floating — hide-on-scroll', () => {
  function scrollTo(y: number): void {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
  }

  afterEach(() => scrollTo(0));

  it('scrolls away on scroll down and comes back on scroll up', () => {
    const el = mount({ 'hide-on-scroll': '' });
    scrollTo(100);
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(true);
    scrollTo(50);
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(false);
  });

  it('ignores scrolls under the threshold', () => {
    const el = mount({ 'hide-on-scroll': '', 'scroll-threshold': '40' });
    scrollTo(20);
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(false);
  });

  it('comes back when focused', () => {
    const el = mount({ 'hide-on-scroll': '' });
    scrollTo(100);
    el.querySelector('button')!.focus();
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(false);
  });

  it('does not scroll away while focus is inside', () => {
    const el = mount({ 'hide-on-scroll': '' });
    el.querySelector('button')!.focus();
    scrollTo(100);
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(false);
  });

  it('starts and stops listening when hide-on-scroll changes', () => {
    const el = mount();
    el.setAttribute('hide-on-scroll', '');
    el.setAttribute('trap-focus', ''); // no effect until an expand
    scrollTo(100);
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(true);
    el.removeAttribute('hide-on-scroll');
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(false);
    scrollTo(300);
    expect(el.classList.contains('a11y-floating--scrolled-away')).toBe(false);
  });
});

describe('a11y-floating — upgraded while the page is parsing', () => {
  it('sets up once the document is parsed', () => {
    const drawer = document.createElement('a11y-drawer');
    drawer.id = 'late';
    const state = vi.spyOn(Document.prototype, 'readyState', 'get').mockReturnValue('loading');
    const el = mount({ controls: 'late', label: 'Menu' });
    expect(el.hasAttribute('role')).toBe(false); // not set up yet
    document.body.appendChild(drawer); // authored after the element
    state.mockReturnValue('complete');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(el.getAttribute('role')).toBe('region');
    expect(el.querySelector('button')!.getAttribute('aria-controls')).toBe('late');
    state.mockRestore();
  });

  it('skips the setup when removed before the document is parsed', () => {
    const state = vi.spyOn(Document.prototype, 'readyState', 'get').mockReturnValue('loading');
    const el = mount({ label: 'Menu' });
    el.remove();
    state.mockReturnValue('complete');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(el.hasAttribute('role')).toBe(false);
    state.mockRestore();
  });
});
