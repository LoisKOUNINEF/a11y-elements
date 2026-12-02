import { expect, test, type Page } from '@playwright/test';

// Served with `require-trusted-types-for 'script'; trusted-types a11y-elements host-test` (see server.mjs).
// Uses the unbundled `dist/core` build: the browser bundles don't export raw()/trustedRaw()/h().
const PAGE = '/e2e/trusted-types.html';
const CORE = '/dist/core/index.js';

async function open(page: Page, path = PAGE): Promise<void> {
  await page.goto(path);
  const supported = await page.evaluate(() => 'trustedTypes' in window);
  test.skip(!supported, 'no Trusted Types in this engine');
}

/** What a render did: the thrown error, or the resulting markup. */
type Outcome = { error: string | null; html: string };

test.describe('Trusted Types enforcement', () => {
  test('control: a plain string written to innerHTML throws', async ({ page }) => {
    await open(page);
    const error = await page.evaluate(() => {
      try {
        document.body.innerHTML = '<b>x</b>';
        return null;
      } catch (e) {
        return (e as Error).name;
      }
    });
    expect(error).toBe('TypeError');
  });

  test('raw() renders through the a11y-elements policy, sanitized', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async (url): Promise<Outcome & { markup: string }> => {
      const { h, raw } = await import(url);
      try {
        const el = h('div', null, raw('<b onclick="x()">a</b><script>x()</script>'));
        const table = h('table', null, raw('<tr><td>1</td></tr>'));
        document.body.append(el, table);
        return { error: null, html: el.innerHTML + '|' + table.innerHTML, markup: String(raw('<i onclick="y">b</i>')) };
      } catch (e) {
        return { error: String(e), html: '', markup: '' };
      }
    }, CORE);
    expect(result.error).toBeNull();
    expect(result.html).toBe('<b>a</b>|<tbody><tr><td>1</td></tr></tbody>');
    expect(result.markup).toBe('<i>b</i>');
  });

  test('a component renders raw() content (snackbar)', async ({ page }) => {
    await open(page);
    const html = await page.evaluate(async () => {
      const core = '/dist/core/index.js';
      const snackbar = '/dist/overlays/snackbar/define.js';
      const { raw } = await import(core);
      const { notify } = await import(snackbar);
      notify(raw('<b>saved</b><img src=x onerror=alert(1)>'));
      await new Promise((r) => setTimeout(r, 50));
      return document.querySelector('.a11y-snackbar__message')?.innerHTML ?? null;
    });
    expect(html).toBe('<b>saved</b><img src="x">');
  });

  test('trustedRaw(): a plain string throws, a host-made TrustedHTML renders unsanitized', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async (url) => {
      const { h, trustedRaw } = await import(url);
      let plain: string | null = null;
      try {
        h('div', null, trustedRaw('<b>x</b>'));
      } catch (e) {
        plain = (e as Error).name;
      }
      const policy = (window as any).trustedTypes.createPolicy('host-test', { createHTML: (s: string) => s });
      const el = h('div', null, trustedRaw(policy.createHTML('<b onclick="f()">x</b>')));
      return { plain, html: el.innerHTML };
    }, CORE);
    expect(result.plain).toBe('TypeError');
    expect(result.html).toBe('<b onclick="f()">x</b>');
  });

  /** Renders raw() through dist/core, then through the browser bundle: two copies of the library, two policies named a11y-elements. */
  async function renderWithTwoCopies(page: Page) {
    return page.evaluate(async () => {
      const core = '/dist/core/index.js';
      const bundle = '/dist/browser/all.js';
      const { h, raw } = await import(core);
      h('div', null, raw('<b>first copy</b>')); // creates the policy
      // The bundle recognizes raw() markup from another copy (Symbol.for brand) and parses it itself.
      const { notify } = await import(bundle);
      let second: string | null = null;
      try {
        notify(raw('<b>second copy</b>'));
        await new Promise((r) => setTimeout(r, 50));
      } catch (e) {
        second = (e as Error).name;
      }
      return { second, html: document.querySelector('.a11y-snackbar__message')?.innerHTML ?? null };
    });
  }

  function collectWarnings(page: Page): string[] {
    const warnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning' && msg.text().includes('a11y-elements')) warnings.push(msg.text());
    });
    return warnings;
  }

  test('a second rendering copy, without allow-duplicates, warns once and is rejected', async ({ page }) => {
    const warnings = collectWarnings(page);
    await open(page);
    expect(await renderWithTwoCopies(page)).toEqual({ second: 'TypeError', html: null });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("'allow-duplicates'");
  });

  test("with 'allow-duplicates', a second copy renders", async ({ page }) => {
    const warnings = collectWarnings(page);
    await open(page, '/e2e/trusted-types.html?dup');
    expect(await renderWithTwoCopies(page)).toEqual({ second: null, html: '<b>second copy</b>' });
    expect(warnings).toHaveLength(0);
  });

  test('a trusted-types list without require-trusted-types-for: raw() renders, no warning', async ({ page }) => {
    const warnings = collectWarnings(page);
    await open(page, '/e2e/trusted-types.html?list');
    const html = await page.evaluate(async (url) => {
      const { h, raw } = await import(url);
      const rendered = h('div', null, raw('<b onclick="x()">a</b>')).innerHTML;
      // The library's createPolicy was refused too: the name isn't on the list.
      let refused = false;
      try {
        (window as any).trustedTypes.createPolicy('a11y-elements', { createHTML: (s: string) => s });
      } catch {
        refused = true;
      }
      return { rendered, refused };
    }, CORE);
    expect(html).toEqual({ rendered: '<b>a</b>', refused: true });
    expect(warnings).toHaveLength(0);
  });
});
