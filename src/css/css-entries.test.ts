import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Locks in the per-element stylesheets (`src/css/<element>.css` →
 * `a11y-elements/css/<element>.css`): one per element with CSS, each with
 * everything it builds on, a `.no-keyframes` twin wherever keyframes are
 * involved, and nothing that would reach outside a scoped host (a widget
 * compiles each file under its own tags) for the non-overlay elements.
 */
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CSS_DIR = join(SRC, 'css');
const IMPORT = /@import url\('([^']+)'\);/g;

/** The files a stylesheet `@import`s, as paths relative to src/, in order. */
function imports(file: string): string[] {
  const css = readFileSync(file, 'utf8');
  return [...css.matchAll(IMPORT)].map((m) => relative(SRC, resolve(dirname(file), m[1]!)));
}

const read = (path: string) => readFileSync(join(SRC, path), 'utf8');
const inlined = (barrel: string) => imports(join(CSS_DIR, barrel)).map(read).join('\n');
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const isKeyframes = (path: string) => path.endsWith('.keyframes.css');

/** Every element with its own stylesheet: `components/<name>/<name>.css` or `overlays/<name>/<name>.css`. */
const elements = ['components', 'overlays'].flatMap((family) =>
  readdirSync(join(SRC, family))
    .filter((name) => existsSync(join(SRC, family, name, `${name}.css`)))
    .map((name) => ({ name, family, own: `${family}/${name}/${name}.css` })),
);

const barrels = readdirSync(CSS_DIR).filter((f) => f.endsWith('.css'));
const a11yOrder = imports(join(SRC, 'a11y.css'));

describe('per-element stylesheets (src/css)', () => {
  it('finds the elements', () => {
    expect(elements.length).toBeGreaterThanOrEqual(30);
  });

  it('has no barrel for something that is not an element (besides tokens.css)', () => {
    const names = new Set(elements.map((e) => e.name));
    const stray = barrels.map((b) => b.replace(/(\.no-keyframes)?\.css$/, '')).filter((n) => n !== 'tokens' && !names.has(n));
    expect(stray).toEqual([]);
  });

  it('tokens.css holds the shared :root tokens only', () => {
    expect(imports(join(CSS_DIR, 'tokens.css'))).toEqual(['overlays/core/overlay-variables.css']);
    for (const barrel of barrels.filter((b) => b !== 'tokens.css')) {
      expect(imports(join(CSS_DIR, barrel)), barrel).not.toContain('overlays/core/overlay-variables.css');
    }
  });

  for (const { name, family, own } of elements) {
    describe(name, () => {
      const barrel = `${name}.css`;
      const pieces = existsSync(join(CSS_DIR, barrel)) ? imports(join(CSS_DIR, barrel)) : [];

      it('has a barrel ending with its own stylesheet (keyframes may follow)', () => {
        expect(pieces.filter((p) => !isKeyframes(p)).at(-1)).toBe(own);
      });

      it('imports existing files, all of them in a11y.css, in its order', () => {
        for (const piece of pieces) expect(existsSync(join(SRC, piece)), piece).toBe(true);
        const positions = pieces.map((p) => a11yOrder.indexOf(p));
        expect(positions.every((i) => i !== -1)).toBe(true);
        expect([...positions].sort((a, b) => a - b)).toEqual(positions);
      });

      const hasKeyframes = pieces.some(isKeyframes);
      it(hasKeyframes ? 'has a .no-keyframes twin without them' : 'has no .no-keyframes twin', () => {
        const twin = join(CSS_DIR, `${name}.no-keyframes.css`);
        expect(existsSync(twin)).toBe(hasKeyframes);
        if (hasKeyframes) expect(imports(twin)).toEqual(pieces.filter((p) => !isKeyframes(p)));
      });

      it('keeps every @keyframes in a .keyframes.css file', () => {
        for (const piece of pieces.filter((p) => !isKeyframes(p))) {
          expect(stripComments(read(piece)), piece).not.toMatch(/@keyframes/);
        }
      });

      // The tooltip can stay in a widget (portal="none"): its file must be as safe there.
      if (family === 'components' || name === 'tooltip') {
        it('is safe for a scoped host: no @keyframes, :root, html, body, :host or @import', () => {
          const css = stripComments(inlined(hasKeyframes ? `${name}.no-keyframes.css` : barrel));
          expect(css).not.toMatch(/@keyframes|@import|:root|:host|(^|[\s,}>+~(])(html|body)\b/);
        });
      }
    });
  }

  it('reads every --a11y-* variable with a fallback, except the ones the elements set from JS', () => {
    const SET_BY_JS = new Set(['--a11y-z-parent', '--a11y-z-modal-layer', '--a11y-switch-thumb-offset']);
    const files = new Set(barrels.flatMap((b) => imports(join(CSS_DIR, b))));
    const missing: string[] = [];
    for (const file of files) {
      if (file === 'overlays/core/overlay-variables.css') continue; // defines the tokens themselves
      for (const [, name] of stripComments(read(file)).matchAll(/var\((--a11y-[\w-]+)\)/g)) {
        if (!SET_BY_JS.has(name!)) missing.push(`${file}: ${name}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
