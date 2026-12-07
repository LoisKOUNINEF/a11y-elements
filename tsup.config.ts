import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig } from 'tsup';

/**
 * tsup flattens array entries to their basename, which would collide since
 * every component has its own `define.ts` — map each one to an output path
 * that mirrors its source location instead (e.g.
 * `components/spinner/define.ts` -> `dist/browser/components/spinner/define.js`).
 */
function findDefineEntries(root: string): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const file of readdirSync(root, { recursive: true }) as string[]) {
    if (file.endsWith('define.ts')) {
      const key = relative(root, join(root, file)).replace(/\.ts$/, '');
      entries[key] = join(root, file);
    }
  }
  return entries;
}

// Browser bundle: one ESM entry per publicly-registrable element (its
// `define.ts` companion) plus `all.js`, for zero-build `<script type="module">`
// usage. Code splitting puts what they share (core) in `chunk-*.js` files next
// to them, so a page loading several elements fetches it once.
const browserConfig = defineConfig({
  entry: { ...findDefineEntries('src'), all: 'src/all.ts' },
  outDir: 'dist/browser',
  format: ['esm'],
  platform: 'browser',
  target: 'es2022',
  splitting: true,
  bundle: true,
  sourcemap: true,
  clean: true,
  dts: false,
  outExtension: () => ({ js: '.js' }),
});

// CSS bundle: resolves src/a11y.css's `@import` chain (the barrel of every
// component/overlay stylesheet) into a single dist/a11y.css, replacing the
// old `sass` CLI compile — no Sass dependency, plain CSS + custom properties.
// a11y-dark.css is the opt-in dark theme, shipped next to it.
// dist/css/<element>.css: one self-contained file per element
// (src/css/ barrels: the element's own CSS plus what it builds on), for pages
// and scoped hosts (widgets, shadow roots) that load only what they use.
function findCssEntries(dir: string): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const file of readdirSync(dir)) {
    if (file.endsWith('.css')) entries[`css/${file.replace(/\.css$/, '')}`] = join(dir, file);
  }
  return entries;
}

const cssConfig = defineConfig({
  entry: { a11y: 'src/a11y.css', 'a11y-dark': 'src/a11y-dark.css', ...findCssEntries('src/css') },
  outDir: 'dist',
  clean: false,
  sourcemap: false,
});

export default [browserConfig, cssConfig];
