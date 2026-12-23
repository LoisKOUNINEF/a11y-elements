import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindOutsideDismiss } from './outside-dismiss.js';
import { registerOpenOverlay, unregisterOpenOverlay } from './overlay-stack.js';

const unbinds: (() => void)[] = [];
afterEach(() => {
  unbinds.splice(0).forEach((u) => u());
  vi.useRealTimers();
  document.body.innerHTML = '';
});

function setUp() {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="panel"><button id="in">In</button></div><button id="out">Out</button>';
  const panel = document.getElementById('panel')!;
  const owner = { close: vi.fn() };
  const onOutside = vi.fn();
  const unbind = bindOutsideDismiss({ owner, isInside: (_path, target) => panel.contains(target), onOutside });
  unbinds.push(unbind);
  return { owner, onOutside, unbind, inside: document.getElementById('in')!, outside: document.getElementById('out')! };
}

describe('bindOutsideDismiss', () => {
  it('ignores the click that opened it (deferred), then reacts to outside clicks only', () => {
    const { onOutside, inside, outside } = setUp();
    outside.click();
    expect(onOutside).not.toHaveBeenCalled();
    vi.runAllTimers();
    inside.click();
    expect(onOutside).not.toHaveBeenCalled();
    outside.click();
    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('leaves a click in an overlay opened after the owner, even if its handler closes that overlay', () => {
    const { owner, onOutside } = setUp();
    vi.runAllTimers();
    registerOpenOverlay(owner);
    // An overlay registers itself: its element is what a click's ancestors are matched against.
    const menu = Object.assign(document.body.appendChild(document.createElement('div')), { close: vi.fn() });
    registerOpenOverlay(menu);
    const item = menu.appendChild(document.createElement('button'));
    item.addEventListener('click', () => unregisterOpenOverlay(menu)); // a menu item closing its menu
    item.click();
    expect(onOutside).not.toHaveBeenCalled();
    unregisterOpenOverlay(owner);
  });

  it('stops listening once unbound, before or after the deferral', () => {
    const first = setUp();
    first.unbind();
    vi.runAllTimers();
    first.outside.click();
    expect(first.onOutside).not.toHaveBeenCalled();
  });
});

describe('bindOutsideDismiss, before the page', () => {
  it('decides before the click handlers: a page stopping propagation does not keep the overlay open', () => {
    const { onOutside, outside } = setUp();
    vi.runAllTimers();
    outside.addEventListener('click', (e) => e.stopPropagation());
    outside.click();
    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('gives <html> a click listener while bound (WebKit taps), and removes it', () => {
    const spyAdd = vi.spyOn(document.documentElement, 'addEventListener');
    const spyRemove = vi.spyOn(document.documentElement, 'removeEventListener');
    const { unbind } = setUp();
    expect(spyAdd).toHaveBeenCalledWith('click', expect.any(Function));
    unbind();
    expect(spyRemove).toHaveBeenCalledWith('click', spyAdd.mock.calls[0]![1]);
  });
});
