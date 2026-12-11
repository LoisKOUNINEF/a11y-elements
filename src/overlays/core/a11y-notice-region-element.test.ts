import { afterEach, describe, expect, it, vi } from 'vitest';
import '../snackbar/define.js';
import '../notification-banner/define.js';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

interface Notice {
  tag: string;
  block: string;
  show: (el: any, message: string, options?: object) => void;
}

const NOTICES: Notice[] = [
  { tag: 'a11y-snackbar', block: 'a11y-snackbar', show: (el, m, o = {}) => el.notify(m, { duration: 60_000, ...o }) },
  { tag: 'a11y-notification-banner', block: 'a11y-notification-banner', show: (el, m, o = {}) => el.show(m, o) },
];

function mount(tag: string): { el: any; before: HTMLInputElement } {
  const before = document.body.appendChild(document.createElement('input'));
  const el = document.body.appendChild(document.createElement(tag));
  return { el, before };
}

/** Moves focus from `from` into `to`, as Tab does: `focusin` carries where it came from. */
function focusFrom(from: HTMLElement, to: HTMLElement): void {
  from.focus();
  to.focus();
}

describe.each(NOTICES)('$tag — dismissing', ({ tag, block, show }) => {
  const close = (item: Element) => item.querySelector<HTMLButtonElement>(`.${block}__close`)!;
  const items = (el: Element) => [...el.querySelectorAll<HTMLElement>(`.${block}`)];

  it('moves focus to the next item when the focused one is dismissed, never to <body>', () => {
    const { el, before } = mount(tag);
    show(el, 'One');
    show(el, 'Two');
    const [first, second] = items(el);
    focusFrom(before, close(first!));
    close(first!).click();
    expect(document.activeElement).toBe(close(second!));
  });

  it('gives focus back to where it came from when the last item is dismissed', () => {
    const { el, before } = mount(tag);
    show(el, 'One');
    focusFrom(before, close(items(el)[0]!));
    close(items(el)[0]!).click();
    expect(document.activeElement).toBe(before);
  });

  it('dismissAll() gives focus back too, when it was inside', () => {
    const { el, before } = mount(tag);
    show(el, 'One');
    show(el, 'Two');
    focusFrom(before, close(items(el)[1]!));
    el.dismissAll();
    expect(document.activeElement).toBe(before);
  });

  it('leaves focus alone when it was elsewhere', () => {
    const { el, before } = mount(tag);
    show(el, 'One');
    before.focus();
    close(items(el)[0]!).click();
    expect(document.activeElement).toBe(before);
  });

  it('runs onAction once the item is gone, then onClose', () => {
    const { el } = mount(tag);
    const calls: string[] = [];
    show(el, 'Archived', {
      actionText: 'Undo',
      onAction: () => calls.push(`action, shown: ${items(el).length}`),
      onClose: () => calls.push('close'),
    });
    el.querySelector(`.${block}__action`).click();
    expect(calls).toEqual(['action, shown: 0', 'close']);
  });

  it('an action without onAction still dismisses, and calls onClose', () => {
    const { el } = mount(tag);
    const onClose = vi.fn();
    show(el, 'Update ready', { actionText: 'OK', onClose });
    el.querySelector(`.${block}__action`).click();
    expect(items(el)).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose for each shown item when the region is removed', async () => {
    const { el } = mount(tag);
    const onClose = vi.fn();
    show(el, 'One', { onClose });
    el.remove();
    await Promise.resolve(); // removal is confirmed in a microtask (a move reconnects first)
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
