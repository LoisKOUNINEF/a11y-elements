// Internal: not re-exported from `a11y-elements/core`.
// Re-exported from every overlay's `define.ts` so zero-build `<script type="module">` users can reach them too.
export * from './zero-build-exports.js';
export { dismissAllOverlays, removeOverlaysWithin } from './overlay-registry.js';
