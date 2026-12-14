import { expect, test, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-toolbar') && !!customElements.get('a11y-dropdown'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

const TOOLBAR = (attrs = '') => `
  <input id="before" aria-label="Before">
  <form><fieldset id="fs" style="border:0;padding:0;margin:0">
    <a11y-toolbar aria-label="Formatting" ${attrs}>
      <button type="button" aria-pressed="false">Bold</button>
      <button type="button" aria-pressed="false">Italic</button>
      <button type="button" id="size">Size</button>
      <a11y-dropdown anchor="size"><div role="menuitem">Small</div><div role="menuitem">Large</div></a11y-dropdown>
      <button type="button">List</button>
    </a11y-toolbar>
  </fieldset></form>
  <input id="after" aria-label="After">`;

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const focusedName = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

test.describe('toolbar', () => {
  test('is one tab stop that remembers the last item (Tab order)', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit Tab skips buttons');
    await setUp(page, TOOLBAR());
    await expect(page.getByRole('toolbar', { name: 'Formatting' })).toHaveAttribute('aria-orientation', 'horizontal');
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    await expect(btn(page, 'Bold')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(btn(page, 'Italic')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#after')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(btn(page, 'Italic')).toBeFocused();
  });

  test('arrows wrap, Home/End jump, RTL swaps', async ({ page }) => {
    await setUp(page, TOOLBAR('dir="rtl"'));
    await btn(page, 'Bold').focus();
    await page.keyboard.press('ArrowLeft');
    expect(await focusedName(page)).toBe('Italic');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await focusedName(page)).toBe('List');
    await page.keyboard.press('Home');
    expect(await focusedName(page)).toBe('Bold');
    await page.keyboard.press('End');
    expect(await focusedName(page)).toBe('List');
  });

  test('ArrowDown on the Size button opens its menu; Escape returns, then arrows rove on', async ({ page }) => {
    await setUp(page, TOOLBAR());
    await btn(page, 'Size').focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Small' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Large' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(btn(page, 'Size')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(btn(page, 'List')).toBeFocused();
  });

  test('a click moves the tab stop', async ({ page }) => {
    await setUp(page, TOOLBAR());
    await btn(page, 'List').click();
    await expect(btn(page, 'List')).toHaveAttribute('tabindex', '0');
    await expect(page.locator('a11y-toolbar [tabindex="0"]')).toHaveCount(1);
  });

  test('a disabled fieldset around it takes it out of the Tab order, and back', async ({ page, browserName }) => {
    await setUp(page, TOOLBAR());
    await btn(page, 'Italic').focus();
    await page.locator('#fs').evaluate((fs) => ((fs as HTMLFieldSetElement).disabled = true));
    expect(await page.evaluate(() => [...document.querySelectorAll('a11y-toolbar button')].every((b) => b.matches(':disabled')))).toBe(true);
    await btn(page, 'Italic').focus();
    await expect(btn(page, 'Italic')).not.toBeFocused();
    if (browserName !== 'webkit') {
      await page.locator('#before').focus();
      await page.keyboard.press('Tab');
      await expect(page.locator('#after')).toBeFocused();
    }

    await page.locator('#fs').evaluate((fs) => ((fs as HTMLFieldSetElement).disabled = false));
    await expect(btn(page, 'Italic')).toHaveAttribute('tabindex', '0');
    if (browserName !== 'webkit') {
      await page.locator('#before').focus();
      await page.keyboard.press('Tab');
      await expect(btn(page, 'Italic')).toBeFocused();
    }
  });
});
