// Bundle size check, per entry point, as a consumer bundles it: `import 'a11y-elements/<group>/<name>'`
// (dist/<group>/<name>/define.js, so run `npm run build` first), minified ESM, and its brotli size.
// Fails when an entry goes over its budget in size-budgets.json, or bundles a module its `forbid` lists.
//
//   node scripts/size.mjs           check
//   node scripts/size.mjs --update  write the current sizes as budgets (rounded up to the next 100 B), keeping `forbid`
import { build } from 'esbuild';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const budgetsFile = join(root, 'size-budgets.json');
const update = process.argv.includes('--update');

if (!existsSync(dist)) {
  console.error('No dist/: run `npm run build` first.');
  process.exit(1);
}

const entries = [];
for (const group of ['components', 'overlays']) {
  for (const name of readdirSync(join(dist, group)).sort()) {
    if (existsSync(join(dist, group, name, 'define.js'))) entries.push(`${group}/${name}`);
  }
}

const budgets = existsSync(budgetsFile) ? JSON.parse(readFileSync(budgetsFile, 'utf8')) : {};
const failures = [];
const rows = [];

for (const entry of entries) {
  const result = await build({
    stdin: { contents: `import './${entry}/define.js';`, resolveDir: dist, sourcefile: 'consumer.js' },
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].contents;
  const min = code.length;
  const brotli = brotliCompressSync(code).length;
  const inputs = Object.entries(Object.values(result.metafile.outputs)[0].inputs)
    .filter(([, info]) => info.bytesInOutput > 0)
    .map(([path]) => relative(dist, join(root, path)).split(sep).join('/'));

  const budget = budgets[entry];
  const status = [];
  if (!budget) status.push('no budget');
  else {
    if (min > budget.min) status.push(`min over by ${min - budget.min} B`);
    if (brotli > budget.brotli) status.push(`brotli over by ${brotli - budget.brotli} B`);
    for (const mod of budget.forbid ?? []) if (inputs.includes(mod)) status.push(`bundles ${mod}`);
  }
  if (status.length && !(update && status.every((s) => !s.startsWith('bundles')))) failures.push(`${entry}: ${status.join(', ')}`);
  rows.push([entry, min, budget?.min, brotli, budget?.brotli, status.join(', ') || 'ok']);

  if (update) {
    const roundUp = (n) => Math.ceil(n / 100) * 100;
    budgets[entry] = { min: roundUp(min), brotli: roundUp(brotli), ...(budget?.forbid ? { forbid: budget.forbid } : {}) };
  }
}

const pad = (v, n) => String(v ?? '—').padStart(n);
console.log(`${'entry'.padEnd(30)} ${pad('min', 7)} ${pad('budget', 7)} ${pad('brotli', 7)} ${pad('budget', 7)}`);
for (const [entry, min, minBudget, br, brBudget, status] of rows) {
  console.log(`${entry.padEnd(30)} ${pad(min, 7)} ${pad(minBudget, 7)} ${pad(br, 7)} ${pad(brBudget, 7)}  ${status}`);
}

if (update) {
  const sorted = Object.fromEntries(Object.keys(budgets).sort().map((k) => [k, budgets[k]]));
  writeFileSync(budgetsFile, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`\nWrote ${relative(root, budgetsFile)}.`);
}

if (failures.length) {
  console.error(`\nSize check failed:\n${failures.map((f) => `  ${f}`).join('\n')}`);
  process.exit(1);
}
