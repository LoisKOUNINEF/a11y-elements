/** Attributes that name an element on their own. */
const NAMING_ATTRS = ['aria-label', 'aria-labelledby', 'title'];

/** Content that names its container without text: an image with alt text, or an icon labelled the ARIA way. */
const NAMING_CONTENT = 'img[alt], input[type="image"][alt], [role="img"][aria-label], [role="img"][aria-labelledby]';

function hasText(value: string | null | undefined): boolean {
  return !!value?.trim();
}

function hasNamingAttr(el: Element, names: readonly string[]): boolean {
  return names.some((name) => hasText(el.getAttribute(name)));
}

/**
 * Whether `el` has an accessible name, for a "you forgot to name this"
 * warning, so it errs towards yes: `aria-label`, `aria-labelledby` (not
 * resolved, since the label may render later), `title`, a `<label>`, text
 * content (which includes an `<svg><title>`), or an image inside it named by
 * `alt` or `aria-label`/`aria-labelledby`. It is not the full name
 * computation.
 */
export function hasAccessibleName(el: Element): boolean {
  if (hasNamingAttr(el, NAMING_ATTRS) || hasText(el.textContent)) return true;
  const labels = (el as Partial<HTMLButtonElement>).labels;
  if (labels && Array.from(labels).some((label) => hasText(label.textContent))) return true;
  return Array.from(el.querySelectorAll(NAMING_CONTENT)).some((image) =>
    hasNamingAttr(image, ['alt', 'aria-label', 'aria-labelledby']),
  );
}
