import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCE_DELAY, CLEAR_AFTER, announce, joinMessages, setLiveText } from './announce.js';

const polite = () => document.querySelector<HTMLElement>('.a11y-live-announcer[aria-live="polite"]');
const assertive = () => document.querySelector<HTMLElement>('.a11y-live-announcer[aria-live="assertive"]');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('announce()', () => {
  it('creates one polite status region at the end of <body>, hidden without any stylesheet', () => {
    announce('Saved');
    announce('Again');
    const region = polite()!;
    expect(document.querySelectorAll('.a11y-live-announcer')).toHaveLength(1);
    expect(region.parentElement).toBe(document.body);
    expect(region.getAttribute('role')).toBe('status');
    expect(region.getAttribute('aria-atomic')).toBe('true');
    expect(region.style.getPropertyValue('position')).toBe('absolute');
    expect(region.style.getPropertyValue('clip-path')).toBe('inset(50%)');
  });

  it('fills the region after a short delay, then clears it', () => {
    announce('Saved');
    expect(polite()!.textContent).toBe('');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('Saved');
    vi.advanceTimersByTime(CLEAR_AFTER);
    expect(polite()!.textContent).toBe('');
  });

  it('empties the region before the same message again, and makes the repeat differ (VoiceOver skips an identical one)', () => {
    announce('Copied');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('Copied');
    announce('Copied');
    expect(polite()!.textContent).toBe('');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('Copied\u00A0');
    announce('Copied');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('Copied');
    announce('Pasted');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('Pasted'); // a different message is left as is
  });

  it('reads messages sent within the same window together', () => {
    announce('3 files added');
    announce('1 file rejected.');
    announce('Done');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('3 files added. 1 file rejected. Done');
  });

  it('keeps assertive messages in their own alert region', () => {
    announce('Saved');
    announce('Connection lost', { politeness: 'assertive' });
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(assertive()!.getAttribute('role')).toBe('alert');
    expect(assertive()!.textContent).toBe('Connection lost');
    expect(polite()!.textContent).toBe('Saved');
  });

  it('ignores blank messages', () => {
    announce('   ');
    expect(polite()).toBeNull();
  });

  it('creates the region again once it left the page', () => {
    announce('One');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    document.body.innerHTML = '';
    announce('Two');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('Two');
  });

  it("isn't held back by a window left open for a page that's gone (timers swapped by a test runner)", () => {
    announce('Old page'); // its timer is dropped below, as when a test switches timers
    vi.clearAllTimers();
    document.body.innerHTML = '';
    announce('New page');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(polite()!.textContent).toBe('New page');
  });

  it("starts afresh in a new document, though the old region is still connected to the old one (a new test window)", () => {
    announce('Old window'); // its timer is dropped below, as when a test runner swaps windows and timers
    vi.clearAllTimers();
    const old = polite()!;
    const next = document.implementation.createHTMLDocument('');
    vi.stubGlobal('document', next);
    try {
      announce('New window');
      vi.advanceTimersByTime(ANNOUNCE_DELAY);
      const region = next.querySelector<HTMLElement>('.a11y-live-announcer[aria-live="polite"]');
      expect(region!.textContent).toBe('New window');
      expect(old.isConnected).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shares its regions with another copy of the module (another bundle)', async () => {
    vi.resetModules();
    const other = await import('./announce.js?copy' as string);
    expect(other.announce).not.toBe(announce);
    announce('From one');
    other.announce('from the other');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(document.querySelectorAll('.a11y-live-announcer')).toHaveLength(1);
    expect(polite()!.textContent).toBe('From one. from the other');
  });
});

describe('joinMessages()', () => {
  it('trims, drops empty ones, and adds a period only where a sentence has none', () => {
    expect(joinMessages([' a ', '', 'b!', 'c?', 'd'])).toBe('a. b! c? d');
    expect(joinMessages(['保存しました。', '完了'])).toBe('保存しました。 完了');
  });
});

describe('setLiveText()', () => {
  it('fills the region after the delay, never emptying it first, and lets a later call win', () => {
    const region = document.createElement('div');
    region.textContent = '3 matches';
    setLiveText(region, '4 matches');
    expect(region.textContent).toBe('3 matches'); // no flicker
    setLiveText(region, '5 matches');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(region.textContent).toBe('5 matches');
    vi.advanceTimersByTime(CLEAR_AFTER);
    expect(region.textContent).toBe('5 matches'); // stays
  });

  it('makes a repeat differ, with a trailing non-breaking space added or removed', () => {
    const region = document.createElement('div');
    region.textContent = '4 matches';
    setLiveText(region, '4 matches');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(region.textContent).toBe('4 matches\u00A0');
    setLiveText(region, '4 matches');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(region.textContent).toBe('4 matches');
  });

  it('clears at once for an empty string', () => {
    const region = document.createElement('div');
    setLiveText(region, 'x');
    setLiveText(region, '');
    vi.advanceTimersByTime(ANNOUNCE_DELAY);
    expect(region.textContent).toBe('');
  });
});
