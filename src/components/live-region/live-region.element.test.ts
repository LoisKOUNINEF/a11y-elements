import { afterEach, describe, expect, it, vi } from 'vitest';
import './define.js';
import type { LiveRegionElement } from './live-region.element.js';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

function mount(html = '<a11y-live-region></a11y-live-region>'): LiveRegionElement {
  document.body.innerHTML = html;
  return document.querySelector('a11y-live-region')!;
}

describe('a11y-live-region', () => {
  it('is a polite, atomic status by default', () => {
    const el = mount();
    expect(el.getAttribute('role')).toBe('status');
    expect(el.getAttribute('aria-live')).toBe('polite');
    expect(el.getAttribute('aria-atomic')).toBe('true');
    expect(el.politeness).toBe('polite');
  });

  it('becomes an alert with politeness="assertive", and back', () => {
    const el = mount('<a11y-live-region politeness="assertive"></a11y-live-region>');
    expect(el.getAttribute('role')).toBe('alert');
    expect(el.getAttribute('aria-live')).toBe('assertive');
    el.politeness = 'polite';
    expect(el.getAttribute('role')).toBe('status');
  });

  it('keeps the content the author put in it', () => {
    const el = mount('<a11y-live-region><strong>Ready</strong></a11y-live-region>');
    expect(el.innerHTML).toBe('<strong>Ready</strong>');
  });

  it('announce() shows the text a moment later without emptying it first, and makes a repeat differ', () => {
    vi.useFakeTimers();
    const el = mount('<a11y-live-region>4 matches</a11y-live-region>');
    el.announce('4 matches');
    expect(el.textContent).toBe('4 matches'); // no flicker
    vi.advanceTimersByTime(100);
    expect(el.textContent).toBe('4 matches\u00A0'); // read again: VoiceOver skips an identical text
  });
});
