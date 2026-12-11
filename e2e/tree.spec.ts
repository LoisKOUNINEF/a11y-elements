import { expect, test, type Page } from '@playwright/test';

/**
 * `<a11y-tree>`'s keyboard, pointer and focus behavior in real engines, with real key presses
 * (jsdom has no layout, no real focus moves, and no default actions such as Ctrl+A selecting text).
 * Items get focus from a click on their label or `focus()`, never Tab: WebKit's Tab skips them.
 */

const node = (key: string, label: string, children = '', attrs = '') =>
  `<li data-tree-item="${key}" ${attrs}><span data-tree-label><span data-tree-toggle></span>${label}</span>${
    children ? `<ul data-tree-group>${children}</ul>` : ''
  }</li>`;

// fruits (open) > apple, banana, cherry (closed) > bing; vegetables (closed) > carrot; grains (lazy)
const MARKUP = `<ul>
  ${node('fruits', 'Fruits', node('apple', 'Apple') + node('banana', 'Banana') + node('cherry', 'Cherry', node('bing', 'Bing')), 'data-tree-expanded')}
  ${node('vegetables', 'Vegetables', node('carrot', 'Carrot'))}
  ${node('grains', 'Grains', '', 'data-tree-parent')}
</ul>`;

async function setUp(page: Page, attrs = '', markup = MARKUP): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-tree'));
  await page.evaluate(
    ([a, m]) => {
      document.body.innerHTML = `<p>Some page text</p><a11y-tree label="Food" ${a}>${m}</a11y-tree>`;
    },
    [attrs, markup],
  );
  await page.waitForFunction(() => document.querySelector('[role="tree"]'));
}

const item = (page: Page, key: string) => page.locator(`[data-tree-item="${key}"]`);
const focusKey = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('data-tree-item') ?? null);
const selectedKeys = (page: Page) => page.evaluate(() => (document.querySelector('a11y-tree') as HTMLElement & { selectedKeys: string[] }).selectedKeys);
const announced = (page: Page) =>
  page.evaluate(() => (document.querySelector('.a11y-live-announcer[role="status"]')?.textContent ?? '').replace(/ /g, ''));

async function focusItem(page: Page, key: string): Promise<void> {
  await item(page, key).evaluate((el) => (el as HTMLElement).focus());
  await expect.poll(() => focusKey(page)).toBe(key);
}

test.describe('a11y-tree', () => {
  test('arrows, Home/End, Right/Left open, close and move', async ({ page }) => {
    await setUp(page);
    await focusItem(page, 'fruits');
    await page.keyboard.press('ArrowDown');
    expect(await focusKey(page)).toBe('apple');
    await page.keyboard.press('End');
    expect(await focusKey(page)).toBe('grains');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect(await focusKey(page)).toBe('cherry'); // bing is hidden
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'cherry')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowRight');
    expect(await focusKey(page)).toBe('bing');
    await page.keyboard.press('ArrowLeft');
    expect(await focusKey(page)).toBe('cherry');
    await page.keyboard.press('ArrowLeft');
    await expect(item(page, 'cherry')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('ArrowLeft');
    expect(await focusKey(page)).toBe('fruits');
    await page.keyboard.press('Home');
    expect(await focusKey(page)).toBe('fruits');
    await expect(page.locator('[data-tree-item][tabindex="0"]')).toHaveCount(1);
  });

  test('Right and Left swap in right-to-left text', async ({ page }) => {
    await setUp(page, 'dir="rtl"');
    await focusItem(page, 'vegetables');
    await page.keyboard.press('ArrowLeft');
    await expect(item(page, 'vegetables')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowLeft');
    expect(await focusKey(page)).toBe('carrot');
    await page.keyboard.press('ArrowRight');
    expect(await focusKey(page)).toBe('vegetables');
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'vegetables')).toHaveAttribute('aria-expanded', 'false');
  });

  test('* opens siblings, typeahead moves, Enter activates', async ({ page }) => {
    await setUp(page);
    await page.evaluate(() => {
      (window as unknown as { activated: string[] }).activated = [];
      document.querySelector('a11y-tree')!.addEventListener('a11y-tree-activate', (e) =>
        (window as unknown as { activated: string[] }).activated.push((e as CustomEvent).detail.key),
      );
    });
    await focusItem(page, 'fruits');
    await page.keyboard.press('*');
    await expect(item(page, 'vegetables')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, 'grains')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, 'cherry')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('c');
    expect(await focusKey(page)).toBe('cherry');
    await page.keyboard.press('c'); // the same letter again: the next match
    expect(await focusKey(page)).toBe('carrot');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => (window as unknown as { activated: string[] }).activated)).toEqual(['carrot']);
  });

  test('single: Space, Enter and clicks select', async ({ page }) => {
    await setUp(page, 'selection="single"');
    await focusItem(page, 'apple');
    await page.keyboard.press('Space');
    await expect(item(page, 'apple')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'apple')).toHaveAttribute('aria-selected', 'true'); // focus moves don't select
    await page.keyboard.press('Enter');
    await expect(item(page, 'banana')).toHaveAttribute('aria-selected', 'true');
    await expect(item(page, 'apple')).toHaveAttribute('aria-selected', 'false');
    await page.locator('[data-tree-item="grains"] > [data-tree-label]').click();
    await expect(item(page, 'grains')).toHaveAttribute('aria-selected', 'true');
    expect(await focusKey(page)).toBe('grains');
  });

  test('multiple: toggles, ranges, select all and unselect all', async ({ page }) => {
    await setUp(page, 'selection="multiple"');
    await expect(page.locator('[role="tree"]')).toHaveAttribute('aria-multiselectable', 'true');
    await focusItem(page, 'apple');
    await page.keyboard.press('Space');
    expect(await selectedKeys(page)).toEqual(['apple']);
    await expect.poll(() => announced(page)).toMatch(/(^|\. )Apple selected$/);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+Space'); // from the anchor, apple
    expect(await selectedKeys(page)).toEqual(['apple', 'banana', 'cherry']);
    await expect.poll(() => announced(page)).toMatch(/(^|\. )3 selected$/);
    await page.keyboard.press('Space'); // toggles cherry off
    expect(await selectedKeys(page)).toEqual(['apple', 'banana']);
    await page.keyboard.press('Shift+ArrowDown');
    expect(await focusKey(page)).toBe('vegetables');
    expect(await selectedKeys(page)).toEqual(['apple', 'banana', 'cherry', 'vegetables']);
    await page.keyboard.press('Control+Shift+End');
    expect(await focusKey(page)).toBe('grains');
    expect(await selectedKeys(page)).toEqual(['apple', 'banana', 'cherry', 'vegetables', 'grains']);
    await page.keyboard.press('Control+Shift+Home');
    expect(await focusKey(page)).toBe('fruits');

    await page.keyboard.press('ControlOrMeta+a'); // everything visible is selected now: unselects all
    expect(await selectedKeys(page)).toEqual([]);
    await expect.poll(() => announced(page)).toMatch(/(^|\. )0 selected$/);
    await page.keyboard.press('ControlOrMeta+a');
    expect(await selectedKeys(page)).toEqual(['fruits', 'apple', 'banana', 'cherry', 'vegetables', 'grains']);
    await expect.poll(() => announced(page)).toMatch(/(^|\. )6 selected$/);
    expect(await page.evaluate(() => String(getSelection()))).toBe(''); // not the page's text
    await page.keyboard.press('ControlOrMeta+a');
    expect(await selectedKeys(page)).toEqual([]);
    await expect(page.locator('[aria-selected="true"]')).toHaveCount(0);
  });

  test('multiple: a click toggles, a Shift+click adds a range', async ({ page }) => {
    await setUp(page, 'selection="multiple"');
    await page.locator('[data-tree-item="apple"] > [data-tree-label]').click();
    expect(await selectedKeys(page)).toEqual(['apple']);
    await page.locator('[data-tree-item="vegetables"] > [data-tree-label]').click({ modifiers: ['Shift'] });
    expect(await selectedKeys(page)).toEqual(['apple', 'banana', 'cherry', 'vegetables']);
    await page.locator('[data-tree-item="banana"] > [data-tree-label]').click();
    expect(await selectedKeys(page)).toEqual(['apple', 'cherry', 'vegetables']);
    expect(await focusKey(page)).toBe('banana');
  });

  test('the toggle opens and closes without selecting', async ({ page }) => {
    await setUp(page, 'selection="multiple"');
    await page.locator('[data-tree-item="vegetables"] [data-tree-toggle]').first().click();
    await expect(item(page, 'vegetables')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, 'carrot')).toBeVisible();
    expect(await selectedKeys(page)).toEqual([]);
    expect(await focusKey(page)).toBe('vegetables');
  });

  test('focus moves to the parent when it closes around the focused item, or the item is removed', async ({ page }) => {
    await setUp(page);
    await focusItem(page, 'banana');
    await page.evaluate(() => (document.querySelector('a11y-tree') as HTMLElement & { collapse(k: string): void }).collapse('fruits'));
    expect(await focusKey(page)).toBe('fruits');

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await focusKey(page)).toBe('apple');
    await page.evaluate(() => document.querySelector('[data-tree-item="apple"]')!.remove());
    await expect.poll(() => focusKey(page)).toBe('fruits');
    await expect(item(page, 'fruits')).toHaveAttribute('tabindex', '0');
  });
});
