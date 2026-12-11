import { expect, test, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-anchor'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

/** The polite announcer's text: batched messages end with the latest one. */
const announced = (page: Page) =>
  page.evaluate(() => (document.querySelector('.a11y-live-announcer[role="status"]')?.textContent ?? '').replace(/\u00a0/g, '')); // repeats are padded with no-break spaces

const hash = (page: Page) => page.evaluate(() => location.hash);

const PAGE = `
  <input id="before" aria-label="Before">
  <a11y-anchor><a href="#details">Jump to details</a></a11y-anchor>
  <div style="height: 3000px"></div>
  <section id="details"><h2>Shipping details</h2><p>…</p></section>
  <div style="height: 1000px"></div>`;

test.describe('anchor', () => {
  test('a same-page jump scrolls to the target, focuses it, updates the URL and announces it', async ({ page }) => {
    await setUp(page, PAGE);
    await page.getByRole('link', { name: 'Jump to details' }).click();
    await expect.poll(() => announced(page)).toMatch(/(^|\. )Navigated to Shipping details$/);
    const target = page.locator('#details');
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
    expect(await hash(page)).toBe('#details');

    // Tab continues from the target, not from the link.
    await page.getByLabel('Before').evaluate((el) => el.remove());
    await page.evaluate(() => document.getElementById('details')!.insertAdjacentHTML('beforeend', '<input id="after" aria-label="After">'));
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('After')).toBeFocused();
  });

  test('Back returns to the previous URL', async ({ page }) => {
    await setUp(page, PAGE);
    await page.getByRole('link', { name: 'Jump to details' }).click();
    expect(await hash(page)).toBe('#details');
    await page.evaluate(() => history.back());
    await expect.poll(() => hash(page)).toBe('');
  });

  test('Space activates the link too', async ({ page }) => {
    await setUp(page, PAGE);
    await page.getByRole('link', { name: 'Jump to details' }).focus();
    await page.keyboard.press('Space');
    await expect(page.locator('#details')).toBeFocused();
    await expect(page.locator('#details')).toBeInViewport();
  });

  test("the target's own tabindex is put back once it loses focus", async ({ page }) => {
    await setUp(
      page,
      PAGE.replace('<section id="details">', '<section id="details" tabindex="0">').replace(
        '<section id="details"',
        '<a11y-anchor><a href="#plain">Jump to plain</a></a11y-anchor><div id="plain">Plain</div><section id="details"',
      ),
    );
    const details = page.locator('#details');
    await page.getByRole('link', { name: 'Jump to details' }).click();
    await expect(details).toBeFocused();
    await expect(details).toHaveAttribute('tabindex', '-1');
    await page.getByLabel('Before').focus();
    await expect(details).toHaveAttribute('tabindex', '0');

    const plain = page.locator('#plain');
    await page.getByRole('link', { name: 'Jump to plain' }).click();
    await expect(plain).toBeFocused();
    await page.getByLabel('Before').focus();
    await expect(plain).not.toHaveAttribute('tabindex');
  });

  test('a link to a missing target is left to the browser, without an announcement', async ({ page }) => {
    await setUp(page, PAGE.replace('href="#details"', 'href="#nowhere"'));
    await page.getByRole('link', { name: 'Jump to details' }).click();
    await expect.poll(() => hash(page)).toBe('#nowhere'); // the browser's own jump
    await page.waitForTimeout(300);
    expect(await announced(page)).not.toMatch(/Navigated/);
  });

  test('a new-tab link gets noopener noreferrer and says it opens a new tab', async ({ page }) => {
    await setUp(page, '<a11y-anchor><a href="https://example.com/" target="_blank" rel="external">External site</a></a11y-anchor>');
    const link = page.getByRole('link', { name: 'External site (opens in new tab)' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('rel', 'external noopener noreferrer');
  });
});
