import { expect, test, type Page } from '@playwright/test';

/** The three loading indicators, each with its default duration. */
const MARKUP = `
  <a11y-button busy><button id="busy">Send</button></a11y-button>
  <a11y-spinner label="Loading"></a11y-spinner>
  <progress class="a11y-progress__bar" aria-label="Loading"></progress>`;

async function durations(page: Page): Promise<{ button: string; spinner: string; progress: string }> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-button') && !!customElements.get('a11y-spinner'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, MARKUP);
  await page.waitForSelector('.a11y-spinner__ring');
  return page.evaluate(() => ({
    button: getComputedStyle(document.querySelector('#busy')!, '::after').animationDuration,
    spinner: getComputedStyle(document.querySelector('.a11y-spinner__ring')!).animationDuration,
    progress: getComputedStyle(document.querySelector('progress')!).animationDuration,
  }));
}

test.describe('loading indicators and prefers-reduced-motion', () => {
  test('run at their own speed by default (control)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await durations(page)).toEqual({ button: '0.8s', spinner: '1s', progress: '1.5s' });
  });

  test('keep moving, 4× slower, under reduce', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await durations(page)).toEqual({ button: '3.2s', spinner: '4s', progress: '6s' });
  });
});
