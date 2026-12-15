/**
 * The host contract: the one module a host framework may replace.
 *
 * Everything that turns markup into nodes goes through here: `appendContent()`
 * (behind `h()`, `notify()`, `showNotificationBanner()`, `confirmDialog()`…)
 * calls `isRaw()` and `rawNodes()`, and `a11y-elements/core` re-exports
 * `raw()`/`trustedRaw()` from here. This file is the default implementation:
 * a11y-elements' own sanitizer and its `a11y-elements` Trusted Types policy.
 *
 * A host with its own sanitizer (Nutin) aliases `dist/core/host.js` to a module
 * with the same exports at build time, so the library uses the host's sanitizer,
 * Trusted Types policy and markup type instead, and the default one isn't
 * bundled. Check an implementation with `runHostContract()`
 * (`a11y-elements/core/host-contract`). The path and the exports of this module
 * change only in a major version. See the README's "Host integration".
 */
import {
  isRaw as defaultIsRaw,
  raw as defaultRaw,
  rawNodes as defaultRawNodes,
  trustedRaw as defaultTrustedRaw,
  type Raw,
} from './template.js';
import type { TrustedHTML } from './trusted-types.js';

export type { Raw } from './template.js';

/**
 * Markup types a host adds, by declaration merging. Each property's type is one
 * more kind of value the content parameters accept (`h()` children,
 * `notify()`'s message…). The property names don't matter.
 *
 * ```ts
 * declare module 'a11y-elements/core/host' {
 *   interface HostMarkup { nutin: SafeHtml }
 * }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-empty-interface, @typescript-eslint/no-empty-object-type
export interface HostMarkup {}

/** The markup types hosts added to `HostMarkup` (`never` when none did). */
export type HostMarkupValue = HostMarkup[keyof HostMarkup];

/** Anything inserted as markup rather than text: `raw()`/`trustedRaw()`, or a host's own markup type. */
export type Markup = Raw | HostMarkupValue;

/**
 * Markup inserted sanitized (see the README's `raw()`). Typed `Markup`: a
 * `Raw` here, and the host's own markup type where a host replaces this module
 * (Nutin's `SafeHtml`), so the type matches what it returns at runtime.
 */
export const raw: (value: string) => Markup = defaultRaw;

/**
 * Markup inserted as is, for markup you wrote yourself. A host that replaces
 * this module may still sanitize it (Nutin does, keeping `id`/`name` values).
 */
export const trustedRaw: (value: string | TrustedHTML) => Markup = defaultTrustedRaw;

/**
 * Whether `value` is markup to insert as HTML rather than as text: made by
 * `raw()`/`trustedRaw()` (in this copy of the library or another one, through
 * the `Symbol.for('a11y-elements/raw')` brand), or a host's markup type.
 */
export const isRaw: (value: unknown) => value is Markup = defaultIsRaw;

/**
 * The nodes of `value`, parsed with an element like `parent` as context (so
 * `<tr>` under a `<tbody>`, SVG under an `<svg>` parse as they will once
 * inserted), detached, and sanitized unless the host trusts them. `parent` is
 * left untouched.
 */
export const rawNodes: (value: Markup, parent: Node | null) => Node[] = defaultRawNodes as (value: Markup, parent: Node | null) => Node[];
