import { expect, test } from '@playwright/test';

test.describe('focusable', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/e2e/page.html');
    await page.waitForFunction(() => !!customElements.get('a11y-focusable'));
    await page.evaluate(() => {
      document.body.innerHTML = '<a11y-focusable aria-disabled="true"><span>Expand</span> menu</a11y-focusable>';
      const w = window as unknown as { clicks: string[] };
      w.clicks = [];
      document.querySelector('a11y-focusable')!.addEventListener('click', () => w.clicks.push('element'));
      document.body.addEventListener('click', () => w.clicks.push('body'));
    });
  });

  const clicks = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { clicks: string[] }).clicks);

  test('a mouse click while aria-disabled="true" reaches no click listener', async ({ page }) => {
    // force: Playwright waits for an aria-disabled element to be enabled; a user's click lands anyway.
    await page.getByText('Expand').click({ force: true });
    await page.getByRole('button', { name: 'Expand menu' }).click({ position: { x: 2, y: 2 }, force: true });
    expect(await clicks(page)).toEqual([]);
  });

  test('once enabled, a mouse click and Enter both reach the listeners', async ({ page }) => {
    await page.evaluate(() => document.querySelector('a11y-focusable')!.removeAttribute('aria-disabled'));
    await page.getByText('Expand').click();
    await page.getByRole('button', { name: 'Expand menu' }).focus();
    await page.keyboard.press('Enter');
    expect(await clicks(page)).toEqual(['element', 'body', 'element', 'body']);
  });
});
