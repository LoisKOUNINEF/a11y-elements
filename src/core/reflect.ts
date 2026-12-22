// Internal: not re-exported from `a11y-elements/core`.

/**
 * Defines, on `ctor`'s prototype, a property per name that reflects the attribute of the same name:
 * reading gives its value or `undefined`, setting an empty value or `undefined` removes it. Declare
 * the properties' types with an interface of the class's name.
 */
export function reflectOptionalStrings(ctor: { prototype: HTMLElement }, names: readonly string[]): void {
  for (const name of names) {
    Object.defineProperty(ctor.prototype, name, {
      get(this: HTMLElement) {
        return this.getAttribute(name) ?? undefined;
      },
      set(this: HTMLElement, value: string | undefined) {
        value ? this.setAttribute(name, value) : this.removeAttribute(name);
      },
      configurable: true,
    });
  }
}
