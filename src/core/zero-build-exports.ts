// Internal: not re-exported from `a11y-elements/core`.
// Re-exported from every `define.ts` so zero-build `<script type="module">` users can reach them too.
export { resetStrings, setStrings } from './strings.js';
export { announce, type AnnounceOptions, type Politeness } from './announce.js';
