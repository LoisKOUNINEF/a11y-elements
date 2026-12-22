/**
 * Keyboard movement shared by the composite widgets (tabs, toolbar, menus,
 * tree): which items arrow keys reach, where each key goes, and typeahead.
 *
 * Disabled items follow the APG ("Focusability of disabled controls"): a
 * natively disabled control (`disabled`, or inside `<fieldset disabled>`)
 * leaves the focus order, since the browser can't focus it anyway; one marked
 * `aria-disabled="true"` stays focusable, so keyboard and screen-reader users
 * can find it, but is never activated or selected.
 */

export type Orientation = 'horizontal' | 'vertical';

/** Whether arrow keys can move focus to `el`: anything but a natively disabled control. */
export function canTakeFocus(el: Element): boolean {
  try {
    return !el.matches(':disabled');
  } catch {
    return !el.hasAttribute('disabled');
  }
}

/** Whether `el` must not be activated or selected: natively disabled, a `disabled` attribute, or `aria-disabled="true"`. */
export function isUnavailable(el: Element): boolean {
  return !canTakeFocus(el) || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
}

export interface RovingOptions {
  /** Which arrows move: Left/Right (`horizontal`, mirrored in RTL) or Up/Down (`vertical`). */
  orientation: Orientation;
  /** Right-to-left: Left moves forward in a horizontal widget. */
  rtl?: boolean;
  /** Whether moving past either end comes back at the other. Default `true`. */
  wrap?: boolean;
}

/**
 * The item `key` moves to from `current`, among `items` (already filtered to
 * those focus can reach): previous/next by the arrows of `orientation`, the
 * first by Home, the last by End. `undefined` for any other key, or past an
 * end without `wrap`. From an item not in `items`, the arrows start at the
 * first or the last.
 */
export function rovingTarget<T extends Element>(items: readonly T[], current: Element | null, key: string, options: RovingOptions): T | undefined {
  if (!items.length) return undefined;
  if (key === 'Home') return items[0];
  if (key === 'End') return items[items.length - 1];
  const vertical = options.orientation === 'vertical';
  const prevKey = vertical ? 'ArrowUp' : options.rtl ? 'ArrowRight' : 'ArrowLeft';
  const nextKey = vertical ? 'ArrowDown' : options.rtl ? 'ArrowLeft' : 'ArrowRight';
  const step = key === nextKey ? 1 : key === prevKey ? -1 : 0;
  if (!step) return undefined;
  const index = items.indexOf(current as T);
  if (index === -1) return step === 1 ? items[0] : items[items.length - 1];
  const next = index + step;
  if (options.wrap === false) return items[next];
  return items[(next + items.length) % items.length];
}

export interface Typeahead {
  /**
   * Adds `char` to what was typed and returns the item whose name starts
   * with it, searching from `current`: one letter (or the same one repeated)
   * moves on to the next match, so repeating it cycles; several letters keep
   * the current item while it still matches.
   */
  match<T>(char: string, items: readonly T[], current: number, nameOf: (item: T) => string): T | undefined;
  /** Forgets what was typed. */
  reset(): void;
}

/** Typeahead for a list of items; what was typed is forgotten `resetMs` after the last key. */
export function createTypeahead({ resetMs = 500 }: { resetMs?: number } = {}): Typeahead {
  let typed = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reset = (): void => {
    clearTimeout(timer);
    timer = undefined;
    typed = '';
  };
  return {
    reset,
    match(char, items, current, nameOf) {
      clearTimeout(timer);
      timer = setTimeout(reset, resetMs);
      typed += char.toLowerCase();
      const repeated = [...typed].every((c) => c === typed[0]);
      const prefix = repeated ? typed[0]! : typed;
      const start = repeated ? current + 1 : Math.max(current, 0);
      for (let i = 0; i < items.length; i++) {
        const item = items[(start + i) % items.length]!;
        if (nameOf(item).trim().toLowerCase().startsWith(prefix)) return item;
      }
      return undefined;
    },
  };
}
