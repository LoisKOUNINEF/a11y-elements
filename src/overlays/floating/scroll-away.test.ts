import { afterEach, describe, expect, it } from 'vitest';
import { bindScrollAway } from './scroll-away.js';

const scrollTo = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  window.dispatchEvent(new Event('scroll'));
};

afterEach(() => scrollTo(0));

describe('bindScrollAway', () => {
  it('hides past the threshold scrolling down, shows scrolling up, and shows on unbind', () => {
    const el = document.createElement('div');
    let pinned = false;
    const unbind = bindScrollAway(el, { threshold: () => 16, keepShown: () => pinned });
    const away = () => el.classList.contains('a11y-floating--scrolled-away');
    scrollTo(10);
    expect(away()).toBe(false); // under the threshold
    scrollTo(100);
    expect(away()).toBe(true);
    scrollTo(50);
    expect(away()).toBe(false);
    pinned = true;
    scrollTo(200);
    expect(away()).toBe(false); // kept shown
    pinned = false;
    scrollTo(300);
    expect(away()).toBe(true);
    unbind();
    expect(away()).toBe(false);
    scrollTo(500);
    expect(away()).toBe(false);
  });
});
