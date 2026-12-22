import { afterEach, describe, expect, it, vi } from 'vitest';
import { canTakeFocus, createTypeahead, isUnavailable, rovingTarget } from './roving.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function items(html: string): HTMLElement[] {
  document.body.innerHTML = html;
  return Array.from(document.body.querySelectorAll<HTMLElement>('[data-item]'));
}

describe('canTakeFocus / isUnavailable', () => {
  it('drops native disabled from focus; keeps aria-disabled focusable but unavailable', () => {
    const [plain, native, inFieldset, aria, attr] = items(`
      <button data-item>Plain</button>
      <button data-item disabled>Native</button>
      <fieldset disabled><button data-item>In a disabled fieldset</button></fieldset>
      <button data-item aria-disabled="true">Aria</button>
      <div data-item role="tab" disabled tabindex="-1">Attribute on a non-control</div>`);
    expect([plain, native, inFieldset, aria, attr].map((el) => canTakeFocus(el!))).toEqual([true, false, false, true, true]);
    expect([plain, native, inFieldset, aria, attr].map((el) => isUnavailable(el!))).toEqual([false, true, true, true, true]);
  });
});

describe('rovingTarget', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => Object.assign(document.createElement('button'), { id }));
  const list = [a!, b!, c!];

  it('moves with the arrows of its orientation, wrapping by default', () => {
    expect(rovingTarget(list, a!, 'ArrowRight', { orientation: 'horizontal' })).toBe(b);
    expect(rovingTarget(list, a!, 'ArrowLeft', { orientation: 'horizontal' })).toBe(c);
    expect(rovingTarget(list, c!, 'ArrowRight', { orientation: 'horizontal' })).toBe(a);
    expect(rovingTarget(list, a!, 'ArrowDown', { orientation: 'horizontal' })).toBeUndefined();
    expect(rovingTarget(list, a!, 'ArrowDown', { orientation: 'vertical' })).toBe(b);
    expect(rovingTarget(list, a!, 'ArrowUp', { orientation: 'vertical' })).toBe(c);
    expect(rovingTarget(list, a!, 'ArrowRight', { orientation: 'vertical' })).toBeUndefined();
  });

  it('mirrors Left/Right in RTL, not Up/Down', () => {
    expect(rovingTarget(list, a!, 'ArrowLeft', { orientation: 'horizontal', rtl: true })).toBe(b);
    expect(rovingTarget(list, a!, 'ArrowRight', { orientation: 'horizontal', rtl: true })).toBe(c);
    expect(rovingTarget(list, a!, 'ArrowDown', { orientation: 'vertical', rtl: true })).toBe(b);
  });

  it('stops at the ends without wrap', () => {
    expect(rovingTarget(list, c!, 'ArrowDown', { orientation: 'vertical', wrap: false })).toBeUndefined();
    expect(rovingTarget(list, a!, 'ArrowUp', { orientation: 'vertical', wrap: false })).toBeUndefined();
    expect(rovingTarget(list, b!, 'ArrowUp', { orientation: 'vertical', wrap: false })).toBe(a);
  });

  it('goes to the first and last with Home and End; starts at an end from outside the list', () => {
    expect(rovingTarget(list, b!, 'Home', { orientation: 'horizontal' })).toBe(a);
    expect(rovingTarget(list, b!, 'End', { orientation: 'horizontal' })).toBe(c);
    expect(rovingTarget(list, null, 'ArrowDown', { orientation: 'vertical' })).toBe(a);
    expect(rovingTarget(list, null, 'ArrowUp', { orientation: 'vertical' })).toBe(c);
    expect(rovingTarget([], null, 'Home', { orientation: 'vertical' })).toBeUndefined();
    expect(rovingTarget(list, a!, 'Enter', { orientation: 'vertical' })).toBeUndefined();
  });
});

describe('createTypeahead', () => {
  const names = ['Apple', 'Avocado', 'Banana', 'Blueberry', 'Cherry'];
  const name = (s: string) => s;

  it('cycles through the items starting with a repeated letter', () => {
    const t = createTypeahead();
    expect(t.match('a', names, 0, name)).toBe('Avocado');
    expect(t.match('a', names, 1, name)).toBe('Apple');
    expect(t.match('A', names, 0, name)).toBe('Avocado'); // case-insensitive
  });

  it('matches a longer prefix, keeping the current item while it still matches', () => {
    const t = createTypeahead();
    expect(t.match('b', names, 0, name)).toBe('Banana');
    expect(t.match('l', names, 2, name)).toBe('Blueberry');
    t.reset();
    expect(t.match('b', names, 1, name)).toBe('Banana');
    expect(t.match('a', names, 2, name)).toBe('Banana'); // "ba" still matches the current one
  });

  it('forgets what was typed after resetMs', () => {
    vi.useFakeTimers();
    const t = createTypeahead({ resetMs: 500 });
    expect(t.match('b', names, 0, name)).toBe('Banana');
    vi.advanceTimersByTime(500);
    expect(t.match('c', names, 2, name)).toBe('Cherry'); // not "bc"
  });

  it('returns undefined when nothing matches, and handles no current item', () => {
    const t = createTypeahead();
    expect(t.match('z', names, 0, name)).toBeUndefined();
    t.reset();
    expect(t.match('c', names, -1, name)).toBe('Cherry');
  });
});
