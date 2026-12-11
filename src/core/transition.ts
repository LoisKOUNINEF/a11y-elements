function toMs(value: string): number {
  const n = parseFloat(value);
  if (Number.isNaN(n)) return 0;
  return value.trim().endsWith('ms') ? n : n * 1000;
}

/**
 * The longest `duration + delay` of `el`'s computed transitions, in ms, and
 * its property: `null` when that's `all`/`none`. CSS repeats the shorter of
 * the duration and delay lists to match `transition-property`.
 */
function longestTransition(el: Element): { ms: number; property: string | null } {
  const style = getComputedStyle(el);
  const properties = style.transitionProperty.split(',').map((p) => p.trim());
  const durations = style.transitionDuration.split(',').map(toMs);
  const delays = style.transitionDelay.split(',').map(toMs);
  let ms = 0;
  let property: string | null = null;
  properties.forEach((name, i) => {
    const total = (durations[i % durations.length] ?? 0) + (delays[i % delays.length] ?? 0);
    if (total > ms) {
      ms = total;
      property = name;
    }
  });
  return { ms, property: property && property !== 'all' && property !== 'none' ? property : null };
}

/**
 * Calls `done` once `el`'s own transition (opening or closing) has finished, and returns a
 * function that cancels the wait (without calling `done`).
 *
 * A bare `transitionend` listener isn't enough on its own:
 * - it never fires when there's no transition at all — the default
 *   stylesheet not loaded, a `0s` duration, or a reduced-motion reset
 *   (`transition: none`) — which would leave the overlay stuck half-closed;
 * - it bubbles, so a descendant's unrelated transition (e.g. a hovered
 *   button's background fade) would end the wait early;
 * - each transitioned property fires its own, so with `opacity .15s,
 *   transform .3s` the first one arrives halfway through.
 *
 * So: no computed transition → `done` runs synchronously; otherwise the
 * first `transitionend` targeting `el` itself for the longest-running
 * property (any, when that can't be told: `all`, or an event without a
 * `propertyName`), with a timeout fallback slightly past the computed
 * duration in case that event is never delivered (e.g. the longest property
 * didn't actually change).
 */
export function whenTransitionDone(el: Element, done: () => void): () => void {
  const { ms, property: longest } = longestTransition(el);
  if (ms <= 0) {
    done();
    return () => {};
  }

  let settled = false;
  const settle = (run: boolean): void => {
    if (settled) return;
    settled = true;
    el.removeEventListener('transitionend', onEnd);
    clearTimeout(timer);
    if (run) done();
  };
  const onEnd = (e: Event): void => {
    if (e.target !== el) return;
    // A shorter property's end (event from a real browser, which names the property): keep waiting.
    const property = (e as TransitionEvent).propertyName;
    if (longest && property && property !== longest) return;
    settle(true);
  };

  el.addEventListener('transitionend', onEnd);
  const timer = setTimeout(() => settle(true), ms + 50);
  return () => settle(false);
}
