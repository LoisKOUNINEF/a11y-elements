import { afterEach, describe, expect, it, vi } from 'vitest';
import './define.js';
import { resetStrings, setStrings } from '../../core/strings.js';
import { showNotificationBanner } from './define.js';
import { raw } from '../../core/template.js';
import type { NotificationBannerElement } from './notification-banner.element.js';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('a11y-notification-banner element', () => {
  it('sanitizes a raw() message as nodes', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.notify(raw('<a href="javascript:x" onclick="x">link</a><script>x()</script>'));

    expect(el.querySelector('.a11y-notification-banner__message').innerHTML).toBe('<a>link</a>');
  });

  it('escapes a plain-string message and inserts a Node one as is', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.notify('<b>text</b>');
    const strong = document.createElement('strong');
    el.notify(strong);
    const [plain, node] = el.querySelectorAll('.a11y-notification-banner__message');
    expect(plain.innerHTML).toBe('&lt;b&gt;text&lt;/b&gt;');
    expect(node.firstChild).toBe(strong);
  });

  it('shows a banner in the top container by default, with no live role, announced politely', () => {
    vi.useFakeTimers();
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.notify('Heads up');

    const banner = el.querySelector('.a11y-notification-banner')!;
    expect(banner.hasAttribute('role')).toBe(false);
    expect(el.hasAttribute('aria-live')).toBe(false);
    vi.advanceTimersByTime(100);
    expect(document.querySelector('.a11y-live-announcer[role="status"]')!.textContent).toBe('Heads up');
    vi.useRealTimers();
    expect(el.querySelector('.a11y-notification-banner-region__top')!.contains(banner)).toBe(true);
  });

  it('an error is announced assertively, once', () => {
    vi.useFakeTimers();
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.notify('Critical error', { type: 'error' });
    vi.advanceTimersByTime(100);
    expect(document.querySelector('.a11y-live-announcer[role="alert"]')!.textContent).toBe('Critical error');
    expect(document.querySelector('.a11y-live-announcer[role="status"]')?.textContent ?? '').toBe('');
    vi.useRealTimers();
  });

  it('a warning gets its own class and is announced politely', () => {
    vi.useFakeTimers();
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.notify('Storage almost full', { type: 'warning' });
    const banner = el.querySelector('.a11y-notification-banner')!;
    expect(banner.classList.contains('a11y-notification-banner--warning')).toBe(true);
    vi.advanceTimersByTime(100);
    expect(document.querySelector('.a11y-live-announcer[role="status"]')!.textContent).toBe('Storage almost full');
    vi.useRealTimers();
  });

  it('never auto-dismisses, even after a very long time', () => {
    vi.useFakeTimers();
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.notify('Persistent');
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(el.querySelector('.a11y-notification-banner')).not.toBeNull();
  });

  it('the close button dismisses it and calls onClose', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    const onClose = vi.fn();
    el.notify('Dismiss me', { onClose });

    (el.querySelector('.a11y-notification-banner__close') as HTMLButtonElement).click();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(el.querySelector('.a11y-notification-banner')).toBeNull();
  });

  it('the action button calls onAction, then dismisses (onClose)', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    const onAction = vi.fn();
    const onClose = vi.fn();
    el.notify('Take action', { actionText: 'Retry', onAction, onClose });

    (el.querySelector('.a11y-notification-banner__action') as HTMLButtonElement).click();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(el.querySelector('.a11y-notification-banner')).toBeNull();
  });

  it('stacks up to 3 banners by default, queueing the rest', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    ['1', '2', '3', '4'].forEach((m) => el.notify(m));
    expect(el.querySelectorAll('.a11y-notification-banner')).toHaveLength(3);
  });

  it('show({ maxStack }) sets the limit on the region', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    ['1', '2', '3', '4'].forEach((m) => el.notify(m, { maxStack: 4 }));
    expect(el.querySelectorAll('.a11y-notification-banner')).toHaveLength(4);
    expect(el.getAttribute('max-stack')).toBe('4');
  });

  it('promotes a queued banner once the active one is dismissed (max-stack="1")', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    el.setAttribute('max-stack', '1');
    document.body.appendChild(el);
    el.notify('First');
    el.notify('Second');
    expect(el.querySelectorAll('.a11y-notification-banner')).toHaveLength(1);

    (el.querySelector('.a11y-notification-banner__close') as HTMLButtonElement).click();
    expect(el.querySelectorAll('.a11y-notification-banner')).toHaveLength(1);
    expect(el.querySelector('.a11y-notification-banner')!.textContent).toContain('Second');
  });

  it('dismissAll() clears the queue silently and force-closes active banners with onClose', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    el.setAttribute('max-stack', '1');
    document.body.appendChild(el);
    const onCloseActive = vi.fn();
    const onCloseQueued = vi.fn();
    el.notify('Active', { onClose: onCloseActive });
    el.notify('Queued', { onClose: onCloseQueued });

    el.dismissAll();

    expect(el.querySelectorAll('.a11y-notification-banner')).toHaveLength(0);
    expect(onCloseActive).toHaveBeenCalledTimes(1);
    expect(onCloseQueued).not.toHaveBeenCalled(); // never shown, dropped silently
  });

  it.each([
    ['onAction', (el: any) => ({ actionText: 'Clear', onAction: () => el.dismissAll() })],
    ['onClose', (el: any) => ({ onClose: () => el.dismissAll() })],
  ])('an %s that calls dismissAll() closes once and keeps the stack count right', (_, options) => {
    const el = document.createElement('a11y-notification-banner') as any;
    el.setAttribute('max-stack', '1');
    document.body.appendChild(el);
    const onClose = vi.fn();
    const opts = options(el);
    const userOnClose = opts.onClose;
    el.notify('First', { ...opts, onClose: () => { onClose(); userOnClose?.(); } });

    const button = el.querySelector(opts.actionText ? '.a11y-notification-banner__action' : '.a11y-notification-banner__close');
    button.click();
    expect(onClose).toHaveBeenCalledTimes(1);

    el.notify('a');
    el.notify('b');
    expect(el.querySelectorAll('.a11y-notification-banner')).toHaveLength(1); // max-stack 1 still holds
  });
});

describe('showNotificationBanner() convenience function', () => {
  it('finds-or-creates a region with zero HTML setup', () => {
    expect(document.querySelector('a11y-notification-banner')).toBeNull();
    showNotificationBanner('Zero-config banner');
    expect(document.querySelector('a11y-notification-banner')).not.toBeNull();
  });
});

describe('a11y-notification-banner — translated dismiss button', () => {
  afterEach(() => resetStrings());

  function region(): any {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    return el;
  }
  const dismissLabels = (el: HTMLElement): (string | null)[] =>
    Array.from(el.querySelectorAll('.a11y-notification-banner__close'), (b) => b.getAttribute('aria-label'));

  it('defaults to "Dismiss"', () => {
    const el = region();
    el.notify('Hi');
    expect(dismissLabels(el)).toEqual(['Dismiss']);
  });

  it('uses setStrings({ dismiss }) for new and already-showing items', () => {
    const el = region();
    el.notify('One');
    setStrings({ dismiss: 'Fermer' });
    el.notify('Two');
    expect(dismissLabels(el)).toEqual(['Fermer', 'Fermer']);
  });

  it('lets dismiss-label win over setStrings, and follows it when it changes', () => {
    const el = region();
    el.setAttribute('dismiss-label', 'Schließen');
    el.notify('One');
    setStrings({ dismiss: 'Fermer' });
    expect(dismissLabels(el)).toEqual(['Schließen']);
    el.removeAttribute('dismiss-label');
    expect(dismissLabels(el)).toEqual(['Fermer']);
  });
});

describe('a11y-notification-banner — position', () => {
  const positionOf = (el: HTMLElement, text: string): string | undefined => {
    const banner = Array.from(el.querySelectorAll<HTMLElement>('.a11y-notification-banner')).find((b) => b.textContent!.includes(text));
    if (banner?.closest('.a11y-notification-banner-region__top')) return 'top';
    if (banner?.closest('.a11y-notification-banner-region__bottom')) return 'bottom';
    return undefined;
  };

  it('defaults to top', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.notify('a');
    expect(positionOf(el, 'a')).toBe('top');
  });

  it('defaults to --a11y-notification-banner-position, read when each banner is shown; the option wins', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.style.setProperty('--a11y-notification-banner-position', ' bottom ');
    el.notify('a');
    el.notify('b', { position: 'top' });
    el.style.setProperty('--a11y-notification-banner-position', "'top'");
    el.notify('c');
    expect(positionOf(el, 'a')).toBe('bottom');
    expect(positionOf(el, 'b')).toBe('top');
    expect(positionOf(el, 'c')).toBe('top');
  });

  it('ignores a corner or unknown value, from CSS or the option, and falls back to top', () => {
    const el = document.createElement('a11y-notification-banner') as any;
    document.body.appendChild(el);
    el.style.setProperty('--a11y-notification-banner-position', 'bottom-right');
    el.notify('a');
    el.notify('b', { position: 'top-left' });
    expect(positionOf(el, 'a')).toBe('top');
    expect(positionOf(el, 'b')).toBe('top');
  });
});

describe('a11y-notification-banner — deprecated show()', () => {
  it('still shows a banner, as notify() does', () => {
    const el = document.createElement('a11y-notification-banner') as NotificationBannerElement;
    document.body.appendChild(el);
    el.show('Heads up', { type: 'warning' });
    expect(el.querySelector('.a11y-notification-banner__message')!.textContent).toBe('Heads up');
    el.remove();
  });
});
