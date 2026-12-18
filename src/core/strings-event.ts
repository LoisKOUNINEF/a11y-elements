/**
 * Dispatched on `document` whenever `setStrings()`/`resetStrings()` runs, so mounted elements can relabel themselves.
 * Its own module: every element listens for it, and importing it from `strings.ts` would bundle the strings
 * table into elements that show no built-in string.
 */
export const STRINGS_CHANGE_EVENT = 'a11y-strings-change';
