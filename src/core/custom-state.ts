// Internal: not re-exported from `a11y-elements/core`.

/**
 * Adds or removes the custom state `name` (`:state(name)`) on the element
 * `internals` belongs to. Does nothing where custom states aren't supported,
 * or where older Chromium throws because it only accepted `--dashed` names.
 */
export function syncState(internals: ElementInternals, name: string, on: boolean): void {
  try {
    if (on) internals.states?.add(name);
    else internals.states?.delete(name);
  } catch {
    // Older Chromium only accepted `--dashed` state names.
  }
}
