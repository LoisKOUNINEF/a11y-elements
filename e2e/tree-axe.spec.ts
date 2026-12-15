import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * `<a11y-tree>` under axe, and item names built from several inline elements.
 *
 * axe reports `label-content-name-mismatch` (WCAG 2.5.3) on every open parent: its subtree holds
 * its children's labels, while its name is its own label only (`aria-labelledby`), as the Tree
 * View pattern wants. axe applies the rule to a role named from content only when it has
 * `aria-label`/`aria-labelledby`, so no markup avoids it without naming each parent by its whole
 * subtree. These tests pin the report and the narrow filter the README documents.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const node = (key: string, label: string, children = '', attrs = '') =>
  `<li data-tree-item="${key}" ${attrs}><span data-tree-label><span data-tree-toggle></span>${label}</span>${
    children ? `<ul data-tree-group>${children}</ul>` : ''
  }</li>`;

const MARKUP = `<a11y-tree label="JSON"><ul>
  ${node('$', '<span>root</span>: <span>{2 keys}</span>', node('$.a', '<span>a</span>: <span>1</span>') + node('$.b', '<span>b</span>: <span>[1 item]</span>', node('$.b[0]', '0: true'), 'data-tree-expanded'), 'data-tree-expanded')}
  ${node('closed', 'closed', node('closed.x', 'x'))}
</ul></a11y-tree>`;

async function setUp(page: Page): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-tree'));
  await page.evaluate((m) => {
    document.body.innerHTML = `<main><h1>Tree</h1>${m}</main>`;
  }, MARKUP);
  await page.waitForFunction(() => document.querySelector('[role="tree"]'));
}

/**
 * The README's filter: drops `label-content-name-mismatch` only for an open treeitem named by
 * its own non-empty `[data-tree-label]`. `target` is axe's selector path (one entry per shadow root).
 */
async function withoutOpenTreeItemMismatch(page: Page, violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations']) {
  const kept = [];
  for (const violation of violations) {
    if (violation.id !== 'label-content-name-mismatch') {
      kept.push(violation);
      continue;
    }
    const nodes = [];
    for (const n of violation.nodes) {
      const expected = await page.evaluate((target) => {
        let root: Document | ShadowRoot | null | undefined = document;
        let el: Element | null = null;
        for (const selector of target as string[]) {
          el = root?.querySelector(selector) ?? null;
          root = el?.shadowRoot;
        }
        if (!el?.matches('[role="treeitem"][aria-expanded="true"]')) return false;
        const label = el.querySelector(':scope > [data-tree-label]');
        return !!label && el.getAttribute('aria-labelledby') === label.id && !!label.textContent?.trim();
      }, n.target);
      if (!expected) nodes.push(n);
    }
    if (nodes.length) kept.push({ ...violation, nodes });
  }
  return kept;
}

test.describe('a11y-tree and axe', () => {
  test('axe reports label-content-name-mismatch on open parents only', async ({ page }) => {
    await setUp(page);
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(violations.map((v) => v.id)).toEqual(['label-content-name-mismatch']);
    const targets = violations[0]!.nodes.map((n) => n.target.join(' ')).sort();
    expect(targets).toEqual(['li[data-tree-item="$"]', 'li[data-tree-item="$.b"]']);
  });

  test('the documented filter leaves nothing, and keeps the rule for everything else', async ({ page }) => {
    await setUp(page);
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(await withoutOpenTreeItemMismatch(page, violations)).toEqual([]);

    // A real mismatch elsewhere is still reported.
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('beforeend', '<button aria-label="Close">Delete all</button>'));
    const again = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const kept = await withoutOpenTreeItemMismatch(page, again.violations);
    expect(kept.map((v) => [v.id, v.nodes.map((n) => n.target.join(' '))])).toEqual([['label-content-name-mismatch', ['button']]]);
  });
});

test.describe('a11y-tree item names', () => {
  test('a label made of several inline elements is named like its visible text', async ({ page }) => {
    await setUp(page);
    const root = page.locator('[data-tree-item="$"]');
    await expect(root).toHaveAccessibleName('root: {2 keys}');
    await expect(page.locator('[data-tree-item="$.a"]')).toHaveAccessibleName('a: 1');
    expect(await page.getByRole('treeitem', { name: 'b: [1 item]', exact: true }).count()).toBe(1);
  });

  test("Chromium's own accessibility tree has the same names", async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP only');
    await setUp(page);
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as { nodes: Array<{ role?: { value: string }; name?: { value: string } }> };
    const names = nodes.filter((n) => n.role?.value === 'treeitem').map((n) => n.name?.value);
    expect(names.sort()).toEqual(['0: true', 'a: 1', 'b: [1 item]', 'closed', 'root: {2 keys}']);
  });

  test('the toggle and the text share one row, the toggle centered on it', async ({ page }) => {
    await setUp(page);
    const geometry = await page.locator('[data-tree-item="$"] > [data-tree-label]').evaluate((label) => {
      const row = label.getBoundingClientRect();
      const toggle = label.querySelector('.a11y-tree__toggle')!.getBoundingClientRect();
      const text = label.querySelector('span:not(.a11y-tree__toggle)')!.getBoundingClientRect();
      return {
        rowHeight: Math.round(row.height),
        toggleOffCenter: Math.abs(toggle.top + toggle.height / 2 - (row.top + row.height / 2)),
        textOffCenter: Math.abs(text.top + text.height / 2 - (row.top + row.height / 2)),
        gap: Math.round(text.left - toggle.right),
      };
    });
    expect(geometry.rowHeight).toBe(32); // min-block-size 1.75rem (content box) + padding, as with the old flex row
    expect(geometry.toggleOffCenter).toBeLessThan(2);
    expect(geometry.textOffCenter).toBeLessThan(2);
    expect(geometry.gap).toBe(4); // --a11y-tree-gap
  });
});
