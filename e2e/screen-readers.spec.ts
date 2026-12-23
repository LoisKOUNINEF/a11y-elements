import { expect, test } from '@playwright/test';

test('the manual screen-reader page runs its scenarios', async ({ page }) => {
  await page.goto('/e2e/screen-readers.html');
  await page.waitForFunction(() => !!customElements.get('a11y-modal'));
  await page.getByRole('button', { name: 'Polite announcement' }).click();
  await expect(page.locator('.a11y-live-announcer[role="status"]:not(.mock-hidden)')).toHaveText('Copied to the clipboard');
  await page.getByRole('button', { name: 'Live region on the page, same text twice' }).click();
  await expect(page.locator('#page-region')).toHaveText('4 matches');
  await page.getByRole('button', { name: 'Show a spinner' }).click();
  await expect(page.getByRole('status', { name: 'Loading results' })).toBeVisible();
});
