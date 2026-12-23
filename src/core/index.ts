/**
 * `a11y-elements/core`. Only what the README documents is public API. These
 * re-exports also reach some of the library's internal plumbing (the overlay
 * registry, inert layers, scroll lock, …): don't rely on it. 2.0 narrows this
 * barrel to the documented functions. New internal modules
 * (`custom-state`, `transitioned-hide`, `tabbable`) are kept out of it.
 */
export * from './host.js';
export * from './dom.js';
export * from './a11y-base-element.js';
export * from './a11y-element.js';
export * from './a11y-wrapper-element.js';
export * from './value-element.js';
export * from './a11y-field-element.js';
export * from './field.js';
export * from './ids.js';
export * from './a11y-overlay-element.js';
export * from './focus-trap.js';
export * from './overlay-registry.js';
export * from './dom-sync.js';
export * from './safe-dom.js';
export * from './transition.js';
export * from './strings.js';
export * from './define-element.js';
export * from './announce.js';
