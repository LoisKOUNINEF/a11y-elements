import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { A11yAnchoredOverlayElement } from './a11y-anchored-overlay-element.js';
import { withAnchoredFocusTrap } from './anchored-focus-trap.js';

class TestAnchored extends A11yAnchoredOverlayElement {}
customElements.define('test-anchored-overlay', TestAnchored);

class TestTrapped extends withAnchoredFocusTrap(A11yAnchoredOverlayElement) {}
customElements.define('test-anchored-trapped', TestTrapped);

let anchor: HTMLButtonElement;

function stubRect(el: Element, rect: Partial<DOMRect>): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {}, ...rect,
  } as DOMRect);
}

beforeEach(() => {
  anchor = document.createElement('button');
  anchor.id = 'trigger';
  document.body.appendChild(anchor);
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 800, configurable: true });
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount(): TestAnchored {
  const el = document.createElement('test-anchored-overlay') as TestAnchored;
  el.setAttribute('anchor', 'trigger');
  el.textContent = 'content';
  document.body.appendChild(el);
  return el;
}

describe('A11yAnchoredOverlayElement', () => {
  it('reads the anchor element from the anchor="<id>" attribute', () => {
    const el = mount();
    expect(el.anchorElement).toBe(anchor);
  });

  it('the .anchorElement property takes precedence over the attribute', () => {
    const el = mount();
    const other = document.createElement('div');
    document.body.appendChild(other);
    el.anchorElement = other;
    expect(el.anchorElement).toBe(other);
  });

  it('builds wrapper chrome around itself on open, with the content class applied', () => {
    stubRect(anchor, { top: 100, left: 100, right: 150, bottom: 130, width: 50, height: 30 });
    const el = mount();
    el.open = true;

    const wrapper = document.querySelector('.a11y-anchored-overlay-wrapper')!;
    expect(wrapper).not.toBeNull();
    expect(wrapper.contains(el)).toBe(true);
    expect(el.classList.contains('a11y-anchored-overlay-content')).toBe(true);
  });

  it('positions the wrapper below the anchor by default (placement=bottom)', () => {
    stubRect(anchor, { top: 100, left: 100, right: 150, bottom: 130, width: 50, height: 30 });
    const el = mount();
    el.open = true;
    stubRect(el.closest('.a11y-anchored-overlay-wrapper')!, { width: 120, height: 40 });
    el.updatePosition();

    const wrapper = document.querySelector<HTMLElement>('.a11y-anchored-overlay-wrapper')!;
    expect(wrapper.getAttribute('data-placement')).toBe('bottom');
    expect(wrapper.style.top).toBe(`${130 + 8}px`); // anchor.bottom + default offset
  });

  it('flips to the opposite side when the preferred side does not fit but the opposite does', () => {
    // anchor near the very bottom of the viewport — 'bottom' placement can't fit, 'top' can.
    stubRect(anchor, { top: 780, left: 100, right: 150, bottom: 795, width: 50, height: 15 });
    const el = mount();
    el.setAttribute('placement', 'bottom');
    el.open = true;
    stubRect(el.closest('.a11y-anchored-overlay-wrapper')!, { width: 100, height: 50 });
    el.updatePosition();

    expect(document.querySelector('.a11y-anchored-overlay-wrapper')!.getAttribute('data-placement')).toBe('top');
  });

  it('measures the wrapper without its transform: the opening scale(0.97) does not shrink it', () => {
    // A 100x50 wrapper at scale(0.97): getBoundingClientRect() reports 97x48.5 until the animation ends.
    stubRect(anchor, { top: 780, left: 940, right: 1000, bottom: 795, width: 60, height: 15 });
    const el = mount();
    el.open = true;
    const wrapper = el.closest<HTMLElement>('.a11y-anchored-overlay-wrapper')!;
    stubRect(wrapper, { width: 97, height: 48.5 });
    const real = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) =>
      target === wrapper ? ({ transform: 'matrix(0.97, 0, 0, 0.97, 0, 0)' } as CSSStyleDeclaration) : real(target, pseudo),
    );
    el.updatePosition();

    expect(wrapper.getAttribute('data-placement')).toBe('top');
    expect(wrapper.style.top).toBe(`${780 - 8 - 50}px`);
    expect(wrapper.style.left).toBe(`${1000 - 100 - 8}px`); // clamped to the viewport, offset kept
  });

  it('reads 3D and absent transforms too', () => {
    stubRect(anchor, { top: 100, left: 940, right: 1000, bottom: 130, width: 60, height: 30 });
    const el = mount();
    el.open = true;
    const wrapper = el.closest<HTMLElement>('.a11y-anchored-overlay-wrapper')!;
    stubRect(wrapper, { width: 50, height: 25 });
    const real = window.getComputedStyle;
    let transform = 'matrix3d(0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)';
    vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) =>
      target === wrapper ? ({ transform } as CSSStyleDeclaration) : real(target, pseudo),
    );
    el.updatePosition();
    expect(wrapper.style.left).toBe(`${1000 - 100 - 8}px`); // 50 / 0.5

    transform = 'none';
    el.updatePosition();
    expect(wrapper.style.left).toBe(`${1000 - 50 - 8}px`);
  });

  it('closes on Escape when not trapping focus', () => {
    const el = mount();
    el.open = true;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.open).toBe(false);
  });

  it('closes on an outside click, deferred so the opening click does not immediately close it', async () => {
    const el = mount();
    el.open = true;

    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.open).toBe(true); // same-tick click is ignored

    await new Promise((r) => setTimeout(r, 0));
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.open).toBe(false);
  });

  it('does not close on a click inside the wrapper or the anchor', async () => {
    const el = mount();
    el.open = true;
    await new Promise((r) => setTimeout(r, 0));

    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.open).toBe(true);

    anchor.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(el.open).toBe(true);
  });

  it('keeps a click listener on <html> while open, so WebKit fires click for a tap on empty space', () => {
    const add = vi.spyOn(document.documentElement, 'addEventListener');
    const remove = vi.spyOn(document.documentElement, 'removeEventListener');
    const clickListeners = (spy: typeof add) => spy.mock.calls.filter(([type]) => type === 'click').map(([, fn]) => fn);
    const first = mount();
    const second = mount();

    first.open = true;
    second.open = true;
    const [firstFn, secondFn] = clickListeners(add);
    expect(clickListeners(add)).toHaveLength(2);
    expect(firstFn).not.toBe(secondFn); // one per overlay: closing one leaves the other's in place

    first.open = false;
    expect(clickListeners(remove)).toEqual([firstFn]);
    second.open = false;
    expect(clickListeners(remove)).toEqual([firstFn, secondFn]);
  });

  it('portals itself back out and removes the wrapper after the transition ends', () => {
    const el = mount();
    el.open = true;
    const wrapper = document.querySelector<HTMLElement>('.a11y-anchored-overlay-wrapper')!;
    wrapper.style.transitionDuration = '0.15s'; // jsdom computes no CSS transitions

    el.open = false;
    expect(document.body.contains(wrapper)).toBe(true); // still gated on transitionend
    wrapper.dispatchEvent(new Event('transitionend'));

    expect(document.body.contains(wrapper)).toBe(false);
    expect(document.body.contains(el)).toBe(true);
    // Removed on hide (not just added on show) so the CSS default-hidden
    // rule keyed on this class — see popover.css et al. — actually re-hides
    // the element once the close transition finishes.
    expect(el.classList.contains('a11y-anchored-overlay-content')).toBe(false);
  });
});

describe('A11yAnchoredOverlayElement — placement values and text direction', () => {
  /** Opens with `placement`, the anchor at x 100–150, y 100–130, the wrapper 120×40; returns the wrapper. */
  function openWith(placement: string): HTMLElement {
    stubRect(anchor, { top: 100, left: 100, right: 150, bottom: 130, width: 50, height: 30 });
    const el = mount();
    el.setAttribute('placement', placement);
    el.open = true;
    const wrapper = el.closest<HTMLElement>('.a11y-anchored-overlay-wrapper')!;
    stubRect(wrapper, { width: 120, height: 40 });
    el.updatePosition();
    return wrapper;
  }

  it('an unknown placement falls back to bottom', () => {
    const wrapper = openWith('bottm');
    expect(wrapper.getAttribute('data-placement')).toBe('bottom');
    expect(wrapper.style.top).toBe('138px');
  });

  it('an unknown alignment is dropped, keeping the side', () => {
    expect(openWith('top-middle').getAttribute('data-placement')).toBe('top');
  });

  it('-start and -end follow the text direction on the top and bottom sides', () => {
    expect(openWith('bottom-start').style.left).toBe('100px'); // left edges lined up
    document.body.innerHTML = '';
    anchor = document.body.appendChild(document.createElement('button'));
    anchor.id = 'trigger';
    anchor.style.direction = 'rtl';
    expect(openWith('bottom-start').style.left).toBe('30px'); // right edges lined up: 150 − 120
    document.body.innerHTML = '';
    anchor = document.body.appendChild(document.createElement('button'));
    anchor.id = 'trigger';
    anchor.style.direction = 'rtl';
    expect(openWith('bottom-end').style.left).toBe('100px');
  });

  it('on the left and right sides, -start and -end stay top and bottom whatever the direction', () => {
    anchor.style.direction = 'rtl';
    expect(openWith('right-start').style.top).toBe('100px');
  });
});

describe('A11yAnchoredOverlayElement — lifecycle regressions', () => {
  it('reopening during the close transition leaves a working overlay', () => {
    const el = mount();
    el.open = true;
    const oldWrapper = document.querySelector<HTMLElement>('.a11y-anchored-overlay-wrapper')!;
    oldWrapper.style.transitionDuration = '0.15s';
    el.open = false;
    el.open = true;
    oldWrapper.dispatchEvent(new Event('transitionend'));

    const wrappers = document.querySelectorAll('.a11y-anchored-overlay-wrapper');
    expect(wrappers).toHaveLength(1);
    expect(wrappers[0]!.contains(el)).toBe(true);
  });

  it('stays removed when the consumer removes it while open', () => {
    const el = mount();
    el.open = true;
    el.remove();
    expect(el.isConnected).toBe(false);
    expect(document.querySelector('.a11y-anchored-overlay-wrapper')).toBeNull();
  });

  it('repositions when placement changes while open', () => {
    const el = mount();
    el.open = true;
    const spy = vi.spyOn(el, 'updatePosition');
    el.setAttribute('placement', 'top');
    expect(spy).toHaveBeenCalled();
  });
});

describe('focus trap', () => {
  function mountWith(tag: string): HTMLElement & { open: boolean } {
    const el = document.createElement(tag) as HTMLElement & { open: boolean };
    el.setAttribute('anchor', 'trigger');
    el.setAttribute('trap-focus', '');
    el.innerHTML = '<button>OK</button>';
    document.body.appendChild(el);
    return el;
  }

  it('the base class has none: trap-focus is ignored, and Escape closes it directly', () => {
    const el = mountWith('test-anchored-overlay');
    anchor.focus();
    el.open = true;
    expect(document.activeElement).toBe(anchor);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.open).toBe(false);
  });

  it('withAnchoredFocusTrap() traps focus while trap-focus is set, and Escape closes it', () => {
    const el = mountWith('test-anchored-trapped');
    anchor.focus();
    el.open = true;
    expect(document.activeElement).toBe(el.querySelector('button'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(el.open).toBe(false);
  });

  it('withAnchoredFocusTrap() without trap-focus: no trap', () => {
    const el = mountWith('test-anchored-trapped');
    el.removeAttribute('trap-focus');
    anchor.focus();
    el.open = true;
    expect(document.activeElement).toBe(anchor);
  });
});
