/**
 * The shared overlay plumbing, one module per concern:
 *
 * - `overlay-events`: the `a11y-overlay-open`/`-close` events and close reasons
 * - `overlay-stack`: the open overlays in opening order, `dismissAllOverlays()`, nested stacking
 * - `overlay-portals`: where each overlay was authored before moving to `<body>`, `removeOverlaysWithin()`
 * - `inert-layers`: what's `inert` behind the top modal, and the modal z-index layer
 * - `live-ownership`: the top modal dialog owning the live regions (`aria-owns`)
 * - `scroll-lock`: the reference-counted page scroll lock
 *
 * Their page-wide state lives in `overlay-state`. This module re-exports them all.
 */
export * from './overlay-events.js';
export * from './overlay-stack.js';
export * from './overlay-portals.js';
export * from './inert-layers.js';
export * from './live-ownership.js';
export * from './scroll-lock.js';
