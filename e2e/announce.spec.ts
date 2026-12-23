import { expect, test } from '@playwright/test';
import { loadPage } from './support.js';

test.describe('announce', () => {
  test('still announces while a modal is open: its region is never inert', async ({ page }) => {
    await loadPage(page, '<main><p>Page</p></main><a11y-modal open><h2>Dialog</h2><button>OK</button></a11y-modal>');
    await expect(page.locator('main')).toHaveAttribute('inert', '');
    await page.evaluate(async () => {
      const m = await import('/dist/browser/all.js' as string);
      m.announce('Saved');
      m.announce('Saved again');
    });
    const region = page.locator('.a11y-live-announcer[role="status"]');
    await expect(region).toHaveText('Saved. Saved again');
    expect(await region.evaluate((el) => el.closest('[inert]') === null && el.getBoundingClientRect().width <= 1)).toBe(true);
  });

  test('<a11y-live-region> announce() makes a repeat differ, without emptying it first', async ({ page }) => {
    await loadPage(page, '<a11y-live-region>4 matches</a11y-live-region>');
    const region = page.locator('a11y-live-region');
    await expect(region).toHaveAttribute('role', 'status');
    const sequence = await region.evaluate(async (el: HTMLElement & { announce(t: string): void }) => {
      el.announce('4 matches');
      const first = el.textContent;
      await new Promise((r) => setTimeout(r, 150));
      return [first, el.textContent];
    });
    expect(sequence).toEqual(['4 matches', '4 matches\u00A0']); // no flicker; a trailing non-breaking space so VoiceOver reads it again
  });
});
