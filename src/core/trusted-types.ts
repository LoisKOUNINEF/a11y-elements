/**
 * Trusted Types, opt-in: used only where `trustedTypes` exists, so pages
 * without a Trusted Types CSP see no change.
 *
 * The `a11y-elements` policy passes markup through as it is. That's safe
 * only because of where it is used: `raw()` markup is parsed into the inert
 * document behind a `<template>` (nothing loads or runs there) and sanitized
 * as nodes before anything is attached to the page. It is never used for
 * `trustedRaw()`, whose markup is inserted unsanitized: under a Trusted Types
 * CSP that needs a `TrustedHTML` made by the host's own policy.
 *
 * - Never a `default` policy, which would pass every sink on the page.
 * - Created on first use, so a copy of the library that never renders never
 *   asks for the name.
 * - Module-private: no way to reach it from outside, so listing
 *   `a11y-elements` in `trusted-types` allows only this parse step. A second
 *   copy that renders on the same page gets a duplicate-name error unless the
 *   CSP has `'allow-duplicates'`: it warns once and writes plain strings,
 *   which the browser then rejects.
 */

import { doc } from './safe-dom.js';

export const POLICY_NAME = 'a11y-elements';

/**
 * A `TrustedHTML` value (TypeScript's DOM lib doesn't declare the type yet).
 * `@types/trusted-types` brands its own with a private member, so its public
 * shape is empty and no brand here could match it. Instead this rules out
 * the likely mistakes: primitives (`object`) and DOM nodes (`nodeType`).
 */
export type TrustedHTML = object & { readonly nodeType?: never };

interface HtmlPolicy {
  createHTML(markup: string): TrustedHTML;
}

interface TrustedTypesFactory {
  createPolicy(name: string, rules: { createHTML(markup: string): string }): HtmlPolicy;
  isHTML(value: unknown): boolean;
}

/**
 * The page's `trustedTypes`, if it is the real one. Where the browser has
 * none, an element with `id="trustedTypes"` (which `raw()` content can carry)
 * is what `window.trustedTypes` returns: check for its methods.
 */
function factory(): TrustedTypesFactory | undefined {
  const tt = (globalThis as { trustedTypes?: Partial<TrustedTypesFactory> }).trustedTypes;
  return tt && typeof tt.createPolicy === 'function' && typeof tt.isHTML === 'function' ? (tt as TrustedTypesFactory) : undefined;
}

/**
 * Whether a plain string written to an HTML sink is rejected, i.e. the CSP
 * has `require-trusted-types-for 'script'`. Probed only once a policy
 * couldn't be created; under enforcement the probe itself adds one
 * violation report.
 */
function enforced(): boolean {
  try {
    doc.createElement('template').innerHTML = '';
    return false;
  } catch {
    return true;
  }
}

/** Whether `value` is a real `TrustedHTML`; always false where Trusted Types don't exist. */
export function isTrustedHTML(value: unknown): value is TrustedHTML {
  return typeof value === 'object' && value !== null && factory()?.isHTML(value) === true;
}

let policy: HtmlPolicy | undefined;
let failed = false;

function getPolicy(): HtmlPolicy | undefined {
  if (policy || failed) return policy;
  const tt = factory();
  if (!tt) return undefined;
  try {
    policy = tt.createPolicy(POLICY_NAME, { createHTML: (markup) => markup });
  } catch (error) {
    // Not listed in the CSP's `trusted-types`, or a second copy without 'allow-duplicates'.
    // Without enforcement plain strings still work: a `trusted-types` list alone isn't worth a warning.
    failed = true;
    if (!enforced()) return undefined;
    console.warn(
      `a11y-elements: could not create the "${POLICY_NAME}" Trusted Types policy. ` +
        `List ${POLICY_NAME} in the CSP's trusted-types, and add 'allow-duplicates' if more than one copy of a11y-elements is loaded.`,
      error,
    );
  }
  return policy;
}

/** `markup` as `TrustedHTML` where Trusted Types exist, else as is. Only for markup parsed into an inert template and sanitized before use. */
export function toTrustedHTML(markup: string): string | TrustedHTML {
  const p = getPolicy();
  return p ? p.createHTML(markup) : markup;
}
