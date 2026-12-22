import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnchorBinding } from './anchor-binding.js';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const settle = () => Promise.resolve();

function button(id: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.id = id;
  return el;
}

function binding(id: string) {
  const log: string[] = [];
  const b = new AnchorBinding({
    resolve: () => document.getElementById(id),
    bind: (el) => log.push(`bind ${el.textContent}`),
    unbind: (el) => log.push(`unbind ${el.textContent}`),
  });
  return { b, log };
}

describe('AnchorBinding', () => {
  it('binds the element found now, and nothing twice', () => {
    const first = document.body.appendChild(button('a'));
    first.textContent = '1';
    const { b, log } = binding('a');
    b.sync();
    b.sync();
    expect(b.element).toBe(first);
    expect(log).toEqual(['bind 1']);
    b.release();
  });

  it('moves to a new element with the same id, unbinding the old one', async () => {
    const first = document.body.appendChild(button('a'));
    first.textContent = '1';
    const { b, log } = binding('a');
    b.sync();
    const second = button('a');
    second.textContent = '2';
    first.replaceWith(second);
    await settle();
    expect(log).toEqual(['bind 1', 'unbind 1', 'bind 2']);
    expect(b.element).toBe(second);
    b.release();
    expect(log.at(-1)).toBe('unbind 2');
  });

  it('binds an element added, or given the id, later', async () => {
    const { b, log } = binding('a');
    b.sync();
    expect(b.element).toBeNull();
    const later = document.body.appendChild(document.createElement('button'));
    later.textContent = 'late';
    later.id = 'a';
    await settle();
    expect(log).toEqual(['bind late']);
    b.release();
  });

  it('stops watching the page once the last binding is released', async () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
    const one = binding('a');
    const two = binding('b');
    one.b.sync();
    two.b.sync();
    one.b.release();
    expect(disconnect).not.toHaveBeenCalled();
    two.b.release();
    expect(disconnect).toHaveBeenCalledTimes(1);
    document.body.appendChild(button('a'));
    await settle();
    expect(one.log).toEqual([]);
  });
});
