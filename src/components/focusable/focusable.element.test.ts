import { afterEach, describe, expect, it, vi } from 'vitest';
import './define.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function mount(innerHtml = 'Menu'): HTMLElement {
  const el = document.createElement('a11y-focusable');
  el.innerHTML = innerHtml;
  document.body.appendChild(el);
  return el;
}

describe('a11y-focusable', () => {
  it('applies role=button and tabindex=0', () => {
    const el = mount();
    expect(el.getAttribute('role')).toBe('button');
    expect(el.getAttribute('tabindex')).toBe('0');
  });

  it('preserves its own light-DOM content', () => {
    const el = mount('<svg aria-hidden="true"></svg> Menu');
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.textContent?.trim()).toBe('Menu');
  });

  it('keeps its children (identity and listeners) when it re-renders', () => {
    const el = mount('<span>Menu</span>');
    const child = el.querySelector('span')!;
    const spy = vi.fn();
    child.addEventListener('click', spy);
    el.setAttribute('aria-label', 'Expand menu');
    expect(el.querySelector('span')).toBe(child);
    child.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('reflects an aria-label attribute (read natively, not managed by the element)', () => {
    const el = mount();
    el.setAttribute('aria-label', 'Expand menu');
    expect(el.getAttribute('aria-label')).toBe('Expand menu');
  });

  it('Enter triggers a real click event', () => {
    const el = mount();
    const spy = vi.fn();
    el.addEventListener('click', spy);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('Space triggers a real click event and prevents the page from scrolling', () => {
    const el = mount();
    const spy = vi.fn();
    el.addEventListener('click', spy);
    const evt = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    el.dispatchEvent(evt);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(evt.defaultPrevented).toBe(true);
  });

  it('other keys do not trigger a click', () => {
    const el = mount();
    const spy = vi.fn();
    el.addEventListener('click', spy);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('a real mouse click also fires exactly once (no double-firing from the keydown handler)', () => {
    const el = mount();
    const spy = vi.fn();
    el.addEventListener('click', spy);
    el.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('does not accumulate duplicate listeners across re-renders (aria-label changes)', () => {
    const el = mount();
    el.setAttribute('aria-label', 'a');
    el.setAttribute('aria-label', 'b');
    const spy = vi.fn();
    el.addEventListener('click', spy);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('warns once (not repeatedly) when there is no accessible name', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = mount('');
    expect(warn).toHaveBeenCalledTimes(1);

    // Further re-renders (still no accessible name) must not warn again.
    el.setAttribute('aria-label', 'x');
    el.removeAttribute('aria-label');
    expect(warn).toHaveBeenCalledTimes(1);

    warn.mockRestore();
  });

  it('does not warn when there is visible text content or an aria-label', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    mount('Menu'); // has text content

    const labeled = document.createElement('a11y-focusable');
    labeled.setAttribute('aria-label', 'Expand menu'); // set before connecting, so it's never label-less
    document.body.appendChild(labeled);

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('leaves Enter/Space from a nested control to that control', () => {
    const el = mount('Card <input aria-label="Qty">');
    const onClick = vi.fn();
    el.addEventListener('click', onClick);
    const input = el.querySelector('input')!;
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    input.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false); // the space still types
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('does nothing on Enter/Space while aria-disabled', () => {
    const el = mount();
    el.setAttribute('aria-disabled', 'true');
    const onClick = vi.fn();
    el.addEventListener('click', onClick);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps a consumer's own tabindex", () => {
    const el = document.createElement('a11y-focusable');
    el.setAttribute('tabindex', '-1');
    el.textContent = 'Item';
    document.body.appendChild(el);
    expect(el.getAttribute('tabindex')).toBe('-1');
  });

  it('does not warn when named by aria-labelledby or title', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.body.insertAdjacentHTML('beforeend', '<span id="name">Menu</span>');
    for (const [attr, value] of [['aria-labelledby', 'name'], ['title', 'Menu']]) {
      const el = document.createElement('a11y-focusable');
      el.setAttribute(attr!, value!);
      document.body.appendChild(el);
    }
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('does not warn when named by an image inside it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mount('<img src="menu.svg" alt="Menu">');
    mount('<svg role="img" aria-label="Menu"></svg>');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('a pointer click while aria-disabled="true" reaches no click listener, as the keyboard', () => {
    const el = mount();
    el.setAttribute('aria-disabled', 'true');
    const onElement = vi.fn();
    const onBody = vi.fn();
    el.addEventListener('click', onElement);
    document.body.addEventListener('click', onBody);
    el.click();
    el.firstChild!.parentElement!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onElement).not.toHaveBeenCalled();
    expect(onBody).not.toHaveBeenCalled();
    el.removeAttribute('aria-disabled');
    el.click();
    expect(onElement).toHaveBeenCalledTimes(1);
    document.body.removeEventListener('click', onBody);
  });
});
