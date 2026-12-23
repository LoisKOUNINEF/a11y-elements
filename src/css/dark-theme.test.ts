import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Every colour in the shipped stylesheets must be reachable by `a11y-dark.css`: a
 * `var(--a11y-…, <fallback>)` chain that ends in a raw colour needs one variable along it that
 * the dark theme redefines, or it stays light on a dark page (the checkbox group's "Select all"
 * divider once did). The allow-list holds what is meant to look the same in both themes.
 */
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The status palette, kept as is in dark mode on purpose: saturated backgrounds with their own text colours. */
const STATUS_TOKENS = /^--a11y-color-(?:error|info|success|warning|text|text-on-(?:error|info|success|warning))$/;
/** Black with transparency (backdrops, shadows) darkens whatever is behind it, in either theme. */
const TRANSLUCENT_BLACK = /^(?:rgba?\(\s*0[\s,]+0[\s,]+0\s*(?:[,/]\s*[\d.]+%?\s*)?\))$/;
const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^)]*\)|\b(?:white|black)\b/gi;

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? cssFiles(path) : path.endsWith('.css') ? [path] : [];
  });
}

const darkTokens = new Set(
  [...readFileSync(join(SRC, 'a11y-dark.css'), 'utf8').matchAll(/(--a11y-[\w-]+)\s*:/g)].map((m) => m[1]!),
);

function closingParen(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  return text.length;
}

interface Chain {
  /** The variables the value goes through to reach `colors`, outermost first. */
  vars: string[];
  /** Raw colours in the value at that level, outside any `var()`. */
  colors: string[];
}

/** Every level of `var()` fallbacks in `value`, with the raw colours written at that level. */
function chains(value: string, vars: string[] = []): Chain[] {
  const found: Chain[] = [];
  let own = '';
  let i = 0;
  while (i < value.length) {
    const at = value.indexOf('var(', i);
    if (at === -1) {
      own += value.slice(i);
      break;
    }
    own += value.slice(i, at);
    const end = closingParen(value, at + 3);
    const inner = value.slice(at + 4, end);
    const comma = inner.indexOf(',');
    if (comma !== -1) found.push(...chains(inner.slice(comma + 1), [...vars, inner.slice(0, comma).trim()]));
    i = end + 1;
  }
  const colors = own.replace(/url\([^)]*\)/g, '').match(COLOR) ?? [];
  if (colors.length) found.push({ vars, colors });
  return found;
}

function lightOnly(): string[] {
  const problems: string[] = [];
  for (const file of cssFiles(SRC)) {
    if (file.endsWith('a11y-dark.css')) continue;
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, prop, value] of css.matchAll(/([\w-]+)\s*:\s*([^;{}]+);/g)) {
      if (prop!.startsWith('--') && darkTokens.has(prop!)) continue; // the token itself, redefined in dark mode
      for (const { vars, colors } of chains(value!, prop!.startsWith('--') ? [prop!] : [])) {
        if (vars.some((name) => darkTokens.has(name))) continue;
        if (vars.length && vars.every((name) => STATUS_TOKENS.test(name))) continue;
        const left = colors.filter((color) => !TRANSLUCENT_BLACK.test(color.replace(/\s+/g, ' ').trim()));
        if (left.length) problems.push(`${relative(SRC, file)}: ${prop}: ${value!.trim()}`);
      }
    }
  }
  return problems;
}

describe('dark theme coverage', () => {
  it('every colour can be reached by a11y-dark.css, apart from the status palette and translucent black', () => {
    expect(lightOnly()).toEqual([]);
  });

  it('finds a light-only fallback (the check works)', () => {
    expect(chains('1px solid #e5e7eb')).toEqual([{ vars: [], colors: ['#e5e7eb'] }]);
    expect(chains('var(--a11y-x, 1px solid var(--a11y-color-border, #d1d5db))')).toEqual([
      { vars: ['--a11y-x', '--a11y-color-border'], colors: ['#d1d5db'] },
    ]);
    expect(darkTokens.has('--a11y-color-border')).toBe(true);
  });
});
