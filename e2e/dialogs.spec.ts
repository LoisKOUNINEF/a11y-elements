import { expect, test, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-drawer') && !!customElements.get('a11y-emergency-dialog'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

/** Focuses the opener (an input: WebKit's Tab skips buttons), then opens `#id`. */
async function openFrom(page: Page, id: string): Promise<void> {
  await page.getByLabel('Opener').focus();
  await page.evaluate((overlayId) => (document.getElementById(overlayId) as HTMLElement & { show(): void }).show(), id);
}

const isOpen = (page: Page, id: string) =>
  page.evaluate((overlayId) => (document.getElementById(overlayId) as HTMLElement & { open: boolean }).open, id);

/** Whether focus is inside the open dialog. */
const focusInDialog = (page: Page) =>
  page.evaluate(() => !!document.activeElement?.closest('[role="dialog"], [role="alertdialog"]'));

/** Its first control: the close button the drawer adds before its content. */
const closeButton = (page: Page) => page.getByRole('button', { name: 'Close dialog' });

const wrapperBox = (page: Page) => page.locator('.a11y-drawer-wrapper').boundingBox();

test.describe('drawer', () => {
  const DRAWER = `
    <input aria-label="Opener">
    <a11y-drawer id="d" edge="left">
      <h2>Filters</h2>
      <input aria-label="Min price">
      <input aria-label="Max price">
    </a11y-drawer>`;

  test('focus moves in once it slides open, Tab stays inside, Escape closes and returns focus', async ({ page }) => {
    await setUp(page, DRAWER);
    await openFrom(page, 'd');
    await expect(closeButton(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Min price')).toBeFocused();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(await focusInDialog(page)).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await expect(page.getByLabel('Opener')).toBeFocused();
  });

  test('it slides in at its edge, and moves when the edge changes while open', async ({ page }) => {
    await setUp(page, DRAWER);
    await openFrom(page, 'd');
    await expect(closeButton(page)).toBeFocused();
    const { width } = page.viewportSize()!;
    await expect.poll(async () => Math.round((await wrapperBox(page))!.x)).toBe(0);

    await page.evaluate(() => document.getElementById('d')!.setAttribute('edge', 'right'));
    await expect
      .poll(async () => {
        const box = (await wrapperBox(page))!;
        return Math.round(box.x + box.width);
      })
      .toBe(width);
    expect(await isOpen(page, 'd')).toBe(true);
  });

  test('a click on the backdrop closes it', async ({ page }) => {
    await setUp(page, DRAWER);
    await openFrom(page, 'd');
    await expect(closeButton(page)).toBeFocused();
    const { width, height } = page.viewportSize()!;
    await page.mouse.click(width - 10, height / 2); // right of a left drawer
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
  });
});

test.describe('emergency dialog', () => {
  const DIALOG = `
    <input aria-label="Opener">
    <a11y-emergency-dialog id="e">
      <h2>Session expired</h2>
      <input aria-label="Code">
    </a11y-emergency-dialog>`;

  test('Escape and a backdrop click leave it open; close() closes it and returns focus', async ({ page }) => {
    await setUp(page, DIALOG);
    await openFrom(page, 'e');
    await expect(page.getByLabel('Code')).toBeFocused();

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await isOpen(page, 'e')).toBe(true);
    await expect(page.getByLabel('Code')).toBeFocused();

    await page.mouse.click(5, 5); // the backdrop: focus falls to <body>, but the dialog stays
    await page.waitForTimeout(300);
    expect(await isOpen(page, 'e')).toBe(true);
    await page.keyboard.press('Tab'); // the trap brings focus back in
    expect(await focusInDialog(page)).toBe(true);

    await page.evaluate(() => (document.getElementById('e') as HTMLElement & { close(): void }).close());
    await expect.poll(() => isOpen(page, 'e')).toBe(false);
    await expect(page.getByLabel('Opener')).toBeFocused();
  });
});
