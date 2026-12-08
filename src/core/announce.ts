import { doc } from './safe-dom.js';

export type Politeness = 'polite' | 'assertive';

export interface AnnounceOptions {
  /** `polite` (default) waits for the screen reader to finish; `assertive` interrupts it. Keep it for urgent messages. */
  politeness?: Politeness;
}

/** Marks the page-wide announcer regions, which modal layers never make `inert` (see `overlay-registry.ts`). */
export const LIVE_ANNOUNCER_CLASS = 'a11y-live-announcer';

/** Between emptying a region and filling it: screen readers notice the change from empty, and a region they just met is registered first. */
export const ANNOUNCE_DELAY = 100;

/** How long announced text stays in the page-wide region, so it isn't found later when browsing. */
export const CLEAR_AFTER = 5000;

interface Channel {
  region: HTMLElement | null;
  /** The text last written, to tell a repeat (see `differentFrom`). */
  last: string;
  pending: string[];
  setTimer: ReturnType<typeof setTimeout> | null;
  clearTimer: ReturnType<typeof setTimeout> | null;
}

interface AnnouncerState {
  polite: Channel;
  assertive: Channel;
  /** Called after a region is created: the overlay registry lets an open modal dialog own it (`aria-owns`). */
  onRegionCreated?: () => void;
}

const channel = (): Channel => ({ region: null, last: '', pending: [], setTimer: null, clearTimer: null });

/**
 * Page-wide, on `globalThis` like the overlay registry: each standalone
 * `dist/browser/**\/define.js` bundle inlines its own copy of this module,
 * and every one of them must announce through the same two regions.
 */
const STATE_KEY = Symbol.for('a11y-elements/announcer');
const store = globalThis as unknown as Record<symbol, AnnouncerState | undefined>;
const state: AnnouncerState = (store[STATE_KEY] ??= { polite: channel(), assertive: channel() });
// A state object created by an older bundle on the same page may predate a field.
state.polite ??= channel();
state.assertive ??= channel();

/** Visually hidden through the CSSOM: no stylesheet needed, and allowed under a strict `style-src` CSP. */
const HIDDEN: Record<string, string> = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: '0',
  border: '0',
  overflow: 'hidden',
  'clip-path': 'inset(50%)',
  'white-space': 'nowrap',
};

function regionFor(politeness: Politeness): HTMLElement {
  const ch = state[politeness];
  // Kept only while it's in this page: a test runner that gives each suite a new window leaves
  // the old region connected, but to the old window's document, where nothing is read.
  if (ch.region?.isConnected && ch.region.ownerDocument === document) return ch.region;
  // A new region (first use, the old one left the page with a swapped <body>, or it's in
  // another document): start the channel afresh too, so a window opened for the old page, whose
  // timer may never fire (test runners swap their fake timers between tests), can't hold every
  // later message back.
  if (ch.setTimer) clearTimeout(ch.setTimer);
  if (ch.clearTimer) clearTimeout(ch.clearTimer);
  ch.setTimer = null;
  ch.clearTimer = null;
  ch.pending = [];
  const region = doc.createElement('div');
  region.className = LIVE_ANNOUNCER_CLASS;
  region.setAttribute('role', politeness === 'assertive' ? 'alert' : 'status');
  region.setAttribute('aria-live', politeness);
  region.setAttribute('aria-atomic', 'true');
  for (const [name, value] of Object.entries(HIDDEN)) region.style.setProperty(name, value);
  doc.body.appendChild(region);
  ch.region = region;
  state.onRegionCreated?.();
  return region;
}

/**
 * Registers what runs after an announcer region is created. The overlay
 * registry uses it so that a region created while a modal is open is
 * owned by its dialog too. Kept on the shared state, so this module never
 * imports the registry, and a bundle without overlays still reaches the
 * registry another bundle brought.
 */
export function onLiveRegionCreated(fn: () => void): void {
  state.onRegionCreated = fn;
}

/** Added to, or removed from, a repeated text: invisible, and not read. */
const NBSP = '\u00A0';

/**
 * `text`, made to differ from `previous` when it's the same message: with a
 * trailing non-breaking space added or removed. VoiceOver skips a live
 * region update that matches the text it just read, even if the region was
 * emptied in between (unless it stayed empty for a while).
 */
function differentFrom(previous: string, text: string): string {
  if (previous === text) return text + NBSP;
  if (previous === text + NBSP) return text;
  return text;
}

const ENDS_SENTENCE = /[.!?…:;。！？]$/u;

/** Messages read as one: each trimmed, with a period between two unless the first already ends a sentence. */
export function joinMessages(messages: readonly string[]): string {
  return messages
    .map((m) => m.trim())
    .filter(Boolean)
    .reduce((text, m) => (!text ? m : `${text}${ENDS_SENTENCE.test(text) ? '' : '.'} ${m}`), '');
}

/**
 * Has screen readers read `message`, through a visually hidden live region
 * the library keeps at the end of `<body>` (one per politeness, shared by
 * every bundle on the page).
 *
 * - The same message twice is read twice: the region is emptied first, and
 *   a repeat gets an invisible trailing space added or removed.
 * - Messages sent within the same short window are read together, so none is lost.
 * - The text is removed a few seconds later.
 * - It still works while a modal or the blocking loader is open: the region
 *   is never made `inert`. It works for content in shadow roots too.
 *
 * ```js
 * announce('Copied to the clipboard');
 * announce('Connection lost', { politeness: 'assertive' });
 * ```
 */
export function announce(message: string, options: AnnounceOptions = {}): void {
  if (typeof document === 'undefined' || !message.trim()) return;
  const politeness: Politeness = options.politeness === 'assertive' ? 'assertive' : 'polite';
  const ch = state[politeness];
  const region = regionFor(politeness);
  ch.pending.push(message);
  if (ch.setTimer) return; // joins the window already open

  if (ch.clearTimer) clearTimeout(ch.clearTimer);
  ch.clearTimer = null;
  region.textContent = '';
  ch.setTimer = setTimeout(() => {
    ch.setTimer = null;
    const text = differentFrom(ch.last, joinMessages(ch.pending));
    ch.pending = [];
    ch.last = text;
    // The region may have been replaced meanwhile (a swapped <body>): use the current one.
    regionFor(politeness).textContent = text;
    ch.clearTimer = setTimeout(() => {
      ch.clearTimer = null;
      if (ch.region) ch.region.textContent = '';
    }, CLEAR_AFTER);
  }, ANNOUNCE_DELAY);
}

const liveTextTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/**
 * Sets the text of a live region an element owns, after `ANNOUNCE_DELAY`, so
 * that it's read even when it's the same as before: a repeat gets a trailing
 * non-breaking space added or removed. It's never emptied first, so visible
 * text doesn't flicker. A later call replaces a pending one; `''` empties the
 * region at once. The text then stays.
 */
export function setLiveText(region: Element, text: string): void {
  const pending = liveTextTimers.get(region);
  if (pending) clearTimeout(pending);
  liveTextTimers.delete(region);
  if (!text) {
    region.textContent = '';
    return;
  }
  liveTextTimers.set(
    region,
    setTimeout(() => {
      liveTextTimers.delete(region);
      region.textContent = differentFrom(region.textContent ?? '', text);
    }, ANNOUNCE_DELAY),
  );
}
