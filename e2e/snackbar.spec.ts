import { expect, test, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-snackbar'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

interface Notify {
  duration?: number;
  actionText?: string;
  position?: string;
}

/** Shows a toast; `onAction`/`onClose` calls are counted on `window.__calls`. */
const notify = (page: Page, message: string, options: Notify = {}) =>
  page.evaluate(
    ({ message, options }) => {
      const w = window as unknown as { __calls: string[] };
      w.__calls = [];
      (document.getElementById('s') as HTMLElement & { notify(m: string, o: object): void }).notify(message, {
        ...options,
        onAction: () => w.__calls.push('action'),
        onClose: () => w.__calls.push('close'),
      });
    },
    { message, options },
  );

const calls = (page: Page) => page.evaluate(() => (window as unknown as { __calls: string[] }).__calls);

const REGION = '<a11y-snackbar id="s"></a11y-snackbar><input id="elsewhere" aria-label="Elsewhere">';

test.describe('snackbar', () => {
  test('a toast dismisses itself after its duration', async ({ page }) => {
    await setUp(page, REGION);
    await notify(page, 'Saved', { duration: 500 });
    const toast = page.locator('.a11y-snackbar');
    await expect(toast).toHaveText(/Saved/);
    await expect(toast).toHaveCount(0, { timeout: 3000 });
    expect(await calls(page)).toEqual(['close']);
  });

  test('hovering the toast pauses its timer, leaving it resumes', async ({ page }) => {
    await setUp(page, REGION);
    await notify(page, 'Saved', { duration: 1000 });
    const toast = page.locator('.a11y-snackbar');
    await toast.hover();
    await page.waitForTimeout(1600); // well past the duration
    await expect(toast).toBeVisible();
    await page.mouse.move(1, 1);
    await expect(toast).toHaveCount(0, { timeout: 3000 });
  });

  test('focus inside the toast pauses its timer, moving focus out resumes', async ({ page }) => {
    await setUp(page, REGION);
    await notify(page, 'Message archived', { duration: 1000, actionText: 'Undo' });
    const toast = page.locator('.a11y-snackbar');
    await page.getByRole('button', { name: 'Undo' }).focus();
    await page.waitForTimeout(1600);
    await expect(toast).toBeVisible();
    await page.getByLabel('Elsewhere').focus();
    await expect(toast).toHaveCount(0, { timeout: 3000 });
    expect(await calls(page)).toEqual(['close']);
  });

  test('the action button runs onAction, the × button only closes', async ({ page }) => {
    await setUp(page, REGION);
    await notify(page, 'Message archived', { duration: 60_000, actionText: 'Undo' });
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.a11y-snackbar')).toHaveCount(0);
    expect(await calls(page)).toEqual(['action', 'close']);

    await notify(page, 'Saved', { duration: 60_000 });
    const close = page.getByRole('button', { name: 'Dismiss' });
    // It overhangs the toast's corner: its part above the toast must still be its own hit area.
    const box = (await close.boundingBox())!;
    const toastTop = (await page.locator('.a11y-snackbar').boundingBox())!.y;
    const point = { x: box.x + box.width / 2, y: box.y + 3 }; // inside the round button, above the toast
    expect(point.y).toBeLessThan(toastTop);
    const hit = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.a11y-snackbar__close'), point);
    expect(hit).toBe(true);
    await page.mouse.click(point.x, point.y);
    await expect(page.locator('.a11y-snackbar')).toHaveCount(0);
    expect(await calls(page)).toEqual(['close']);
  });

  test('the position set in CSS places the toast in that corner', async ({ page }) => {
    await setUp(page, `<style>:root { --a11y-snackbar-position: top-right; }</style>${REGION}`);
    await notify(page, 'Saved', { duration: 60_000 });
    const toast = page.locator('.a11y-snackbar');
    await expect(toast).toBeVisible();
    await expect(page.locator('[data-position="top-right"] .a11y-snackbar')).toHaveCount(1);
    await expect
      .poll(async () => {
        const box = (await toast.boundingBox())!;
        const { width, height } = page.viewportSize()!;
        return box.x + box.width > width / 2 && box.y + box.height < height / 2;
      })
      .toBe(true);
  });

  test('the position option wins over CSS', async ({ page }) => {
    await setUp(page, `<style>:root { --a11y-snackbar-position: top-right; }</style>${REGION}`);
    await notify(page, 'Saved', { duration: 60_000, position: 'bottom-left' });
    await expect(page.locator('[data-position="bottom-left"] .a11y-snackbar')).toHaveCount(1);
  });

  test('closing the focused toast with Enter moves focus to the next one, then back where it was', async ({ page }) => {
    await setUp(page, REGION);
    await notify(page, 'First', { duration: 60_000 });
    await notify(page, 'Second', { duration: 60_000 });
    const elsewhere = page.getByRole('textbox', { name: 'Elsewhere' });
    const closes = page.getByRole('button', { name: 'Dismiss' });
    await elsewhere.focus();
    await closes.first().focus(); // WebKit's Tab skips buttons: focus() from the input instead
    await page.keyboard.press('Enter');
    await expect(closes).toHaveCount(1);
    await expect(closes.first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(closes).toHaveCount(0);
    await expect(elsewhere).toBeFocused();
  });

  test('a notification banner gives focus back the same way', async ({ page }) => {
    await setUp(page, '<a11y-notification-banner id="b"></a11y-notification-banner><input id="elsewhere" aria-label="Elsewhere">');
    await page.evaluate(() => (document.getElementById('b') as HTMLElement & { notify(m: string, o?: object): void }).notify('Update ready', { actionText: 'Later' }));
    const elsewhere = page.getByRole('textbox', { name: 'Elsewhere' });
    await elsewhere.focus();
    await page.getByRole('button', { name: 'Later' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Update ready')).toHaveCount(0);
    await expect(elsewhere).toBeFocused();
  });
});

test.describe('notices and the blocking loader are read through announce()', () => {
  test("only announce()'s regions are live; each message is in them once, without its buttons", async ({ page }) => {
    await setUp(page, '<a11y-snackbar></a11y-snackbar><a11y-notification-banner id="b"></a11y-notification-banner><a11y-blocking-loader id="l" message="Saving"></a11y-blocking-loader>');
    await page.evaluate(() => {
      (document.querySelector('a11y-snackbar') as HTMLElement & { notify(m: string, o?: object): void }).notify('Upload failed', { type: 'error', actionText: 'Retry' });
      (document.getElementById('b') as HTMLElement & { notify(m: string): void }).notify('Draft saved');
    });
    await expect(page.locator('.a11y-live-announcer[role="alert"]')).toHaveText('Upload failed');
    await expect(page.locator('.a11y-live-announcer[role="status"]')).toHaveText('Draft saved');
    await page.evaluate(() => ((document.getElementById('l') as HTMLElement & { open: boolean }).open = true));
    await expect(page.locator('.a11y-live-announcer[role="alert"]')).toHaveText('Saving');

    const live = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[role="alert"], [role="status"], [aria-live]'))
        .filter((el) => !el.closest('[aria-hidden="true"]'))
        .map((el) => el.className),
    );
    expect(live.length).toBeGreaterThan(0);
    for (const className of live) expect(className).toContain('a11y-live-announcer');
  });

  test("the banner's × stays inside the viewport", async ({ page }) => {
    await setUp(page, '<a11y-notification-banner id="b"></a11y-notification-banner>');
    await page.evaluate(() => (document.getElementById('b') as HTMLElement & { notify(m: string): void }).notify('Payment declined'));
    const { viewport, bannerRight, closeRight } = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      bannerRight: document.querySelector('.a11y-notification-banner')!.getBoundingClientRect().right,
      closeRight: document.querySelector('.a11y-notification-banner__close')!.getBoundingClientRect().right,
    }));
    expect(bannerRight).toBeLessThanOrEqual(viewport);
    expect(closeRight).toBeLessThanOrEqual(viewport);
    await page.locator('.a11y-notification-banner__close').click(); // a real click reaches it
    await expect(page.locator('.a11y-notification-banner')).toHaveCount(0);
  });
});
