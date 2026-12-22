import { nodeChildNodes, parseInContext, parseSanitized, sanitizeMarkup } from './sanitize.js';
import { isTrustedHTML, type TrustedHTML } from './trusted-types.js';

/**
 * Markup to insert as HTML rather than as text: made by `raw()` (sanitized)
 * or `trustedRaw()` (as is). Anywhere this library takes content — a `h()`
 * child, a snackbar/banner/`confirmDialog()` message — a plain string is text
 * and a `Raw` is markup, parsed in the context of the element it goes into.
 *
 * Only values made by `raw()`/`trustedRaw()` count: a plain object with an
 * `__html` key (e.g. parsed JSON) is inserted as text like any other value.
 *
 * `__html` and `String()` give the markup as a string (sanitized for
 * `raw()`), which the browser parses a second time when it is assigned to
 * `innerHTML`; inserting it as content parses it only once.
 */
export interface Raw {
  readonly __html: string;
  toString(): string;
}

/**
 * Brands, through `Symbol.for` rather than module-local symbols: a page can
 * hold more than one copy of this module, and markup made through one copy
 * must stay recognized in another. The `dist/browser` entries share a single
 * copy (code splitting puts it in one chunk), but `dist/core` loaded
 * alongside `dist/browser`, or two versions of the package, are two.
 */
const RAW: unique symbol = Symbol.for('a11y-elements/raw');
/** The markup as given, always a string: copies of the library before 1.1 read it, and sanitize anything else. */
const SOURCE: unique symbol = Symbol.for('a11y-elements/raw-source');
/** Set by `trustedRaw()` when given a `TrustedHTML`: what is written to the sink. 1.1+ only. */
const TRUSTED_HTML: unique symbol = Symbol.for('a11y-elements/raw-trusted-html');
/** Set by `trustedRaw()`: insert unsanitized. */
const TRUSTED: unique symbol = Symbol.for('a11y-elements/raw-trusted');

class RawMarkup implements Raw {
  readonly [RAW] = true;
  readonly [SOURCE]: string;
  readonly [TRUSTED]: boolean;
  readonly [TRUSTED_HTML]?: TrustedHTML;

  constructor(source: string, trusted: boolean, trustedHtml?: TrustedHTML) {
    this[SOURCE] = source;
    this[TRUSTED] = trusted;
    if (trustedHtml) this[TRUSTED_HTML] = trustedHtml;
  }

  get __html(): string {
    return this.toString();
  }

  toString(): string {
    return this[TRUSTED] ? this[SOURCE] : sanitizeMarkup(this[SOURCE]);
  }
}

/**
 * Markup inserted sanitized: `<script>`, `<style>`, `<link>`, `<base>`,
 * `<meta>`, event handler attributes, `srcdoc`, `javascript:` URLs, `data:`
 * frame sources and SVG animations of URL attributes are removed, and so is
 * an `id`/`name` that would shadow a built-in of `document` or of a `<form>`
 * (`name="createElement"`, `name="action"`, `id="body"`, …).
 */
export function raw(value: string): Raw {
  return new RawMarkup(value == null ? '' : String(value), false);
}

/**
 * Markup inserted exactly as given, unsanitized. Only for markup you wrote
 * yourself — never for anything user input can reach.
 *
 * Under a Trusted Types CSP (`require-trusted-types-for 'script'`) pass a
 * `TrustedHTML` made by your own policy: a plain string is rejected by the
 * browser when it is inserted. The library's `a11y-elements` policy only
 * covers `raw()`, which it sanitizes.
 */
export function trustedRaw(value: string | TrustedHTML): Raw {
  if (isTrustedHTML(value)) return new RawMarkup(String(value), true, value);
  return new RawMarkup(value == null ? '' : String(value), true);
}

export function isRaw(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && (value as Record<symbol, unknown>)[RAW] === true;
}

/**
 * Parses `value` with `parent` as context and returns its nodes, sanitized
 * unless it came from `trustedRaw()`. Markup from an older bundle (no
 * `SOURCE`, e.g. an `html` result) is its `__html`, sanitized.
 */
export function rawNodes(value: Raw, parent: Node | null): Node[] {
  const brand = value as unknown as Record<symbol, unknown>;
  const source = brand[SOURCE];
  if (typeof source !== 'string') return parseSanitized(value.__html, parent);
  if (brand[TRUSTED] === true) {
    const trustedHtml = brand[TRUSTED_HTML];
    return Array.from(nodeChildNodes(parseInContext(isTrustedHTML(trustedHtml) ? trustedHtml : source, parent)));
  }
  return parseSanitized(source, parent);
}
