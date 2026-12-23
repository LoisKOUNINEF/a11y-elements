import { expect, test, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>` and counts clicks and submits. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-button'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
    const w = window as unknown as { clicks: number; submits: number };
    w.clicks = 0;
    w.submits = 0;
    document.querySelector('#target')!.addEventListener('click', () => w.clicks++);
    document.querySelector('form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      w.submits++;
    });
  }, html);
}

const counts = (page: Page) =>
  page.evaluate(() => {
    const { clicks, submits } = window as unknown as { clicks: number; submits: number };
    return { clicks, submits };
  });

const FORM = (attrs: string) => `
  <form>
    <input id="field" aria-label="Query">
    <a11y-button ${attrs}><button id="target">Send</button></a11y-button>
  </form>`;

test.describe('a11y-button', () => {
  test('an available button clicks and submits as usual (control)', async ({ page }) => {
    await setUp(page, FORM(''));
    await page.locator('#target').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await page.locator('#field').focus();
    await page.keyboard.press('Enter'); // implicit submission
    expect(await counts(page)).toEqual({ clicks: 3, submits: 3 });
  });

  test('disabled-reason: focusable and described, but click, Enter, Space and implicit submission do nothing', async ({ page }) => {
    await setUp(page, FORM('disabled-reason="Type a query first."'));
    const button = page.getByRole('button', { name: 'Send' });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toHaveAccessibleDescription('Type a query first.');
    const box = await page.locator('.a11y-button__reason').boundingBox(); // visually hidden: 1px, clipped
    expect(box!.width).toBeLessThanOrEqual(1);
    expect(box!.height).toBeLessThanOrEqual(1);

    await button.focus();
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await button.click({ force: true }); // Playwright waits for an aria-disabled button to be enabled
    await page.locator('#field').focus();
    await page.keyboard.press('Enter');
    expect(await counts(page)).toEqual({ clicks: 0, submits: 0 });
  });

  test('disabled-reason: Tab still reaches it', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit Tab skips buttons');
    await setUp(page, FORM('disabled-reason="Type a query first."'));
    await page.locator('#field').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#target')).toBeFocused();
  });

  test('busy: unavailable (aria-disabled, no aria-busy), a spinner after the text, one announcement', async ({ page }) => {
    await setUp(page, FORM(''));
    await page.evaluate(() => {
      document.querySelector('a11y-button')!.setAttribute('busy', '');
    });
    const button = page.getByRole('button', { name: 'Send' }); // the spinner adds nothing to the name
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).not.toHaveAttribute('aria-busy');
    await expect(page.locator('.a11y-live-announcer[aria-live="polite"]')).toHaveText('Working…');

    const spinner = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('#target')!, '::after');
      return { content: cs.content, animation: cs.animationName, width: cs.width };
    });
    expect(spinner.content).toBe('""');
    expect(spinner.animation).toBe('a11y-spinner-spin');
    expect(parseFloat(spinner.width)).toBeGreaterThan(0);

    await button.focus();
    await page.keyboard.press('Enter');
    await button.click({ force: true }); // Playwright waits for an aria-disabled button to be enabled
    await page.locator('#field').focus();
    await page.keyboard.press('Enter');
    expect(await counts(page)).toEqual({ clicks: 0, submits: 0 });

    await page.evaluate(() => document.querySelector('a11y-button')!.removeAttribute('busy'));
    await page.locator('#target').click();
    expect(await counts(page)).toEqual({ clicks: 1, submits: 1 });
  });
});
