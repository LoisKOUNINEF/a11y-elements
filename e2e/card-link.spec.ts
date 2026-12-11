import { expect, test, type Page } from '@playwright/test';

/**
 * Loads the page with every element defined, puts a card in `<body>`, and records
 * instead of navigating: link clicks (as an SPA router would) and `window.open` calls.
 */
async function setUp(page: Page): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-card-link'));
  await page.evaluate(() => {
    document.body.innerHTML = `
      <a11y-card-link describe>
        <article style="padding: 24px; width: 420px; border: 1px solid">
          <h3><a href="/articles/why">Why accessible cards?</a></h3>
          <p id="summary" data-card-description>The idea behind the block link pattern, explained step by step.</p>
          <button id="save" type="button">Save for later</button>
        </article>
      </a11y-card-link>`;
    const log: string[] = [];
    (window as unknown as { __log: string[] }).__log = log;
    document.querySelector('a')!.addEventListener('click', (e) => {
      e.preventDefault();
      log.push('link');
    });
    document.getElementById('save')!.addEventListener('click', () => log.push('save'));
    window.open = ((url: string, target: string) => {
      log.push(`open ${new URL(url).pathname} ${target}`);
      return null;
    }) as typeof window.open;
  });
}

const log = (page: Page) => page.evaluate(() => (window as unknown as { __log: string[] }).__log);

test.describe('card-link', () => {
  test('the link is named by its title and described by the summary', async ({ page }) => {
    await setUp(page);
    const link = page.getByRole('link', { name: 'Why accessible cards?' });
    await expect(link).toHaveAccessibleDescription(/The idea behind the block link pattern/);
  });

  test('a click on the rest of the card follows the link', async ({ page }) => {
    await setUp(page);
    await page.locator('#summary').click();
    expect(await log(page)).toEqual(['link']);
    await page.locator('article').click({ position: { x: 400, y: 10 } }); // padding, no content
    expect(await log(page)).toEqual(['link', 'link']);
  });

  test('selecting text in the card does not follow the link', async ({ page }) => {
    await setUp(page);
    const box = (await page.locator('#summary').boundingBox())!;
    await page.mouse.move(box.x + 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 150, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    expect(await page.evaluate(() => window.getSelection()!.toString().length)).toBeGreaterThan(0);
    expect(await log(page)).toEqual([]);
  });

  test('a click on another control inside runs only that control', async ({ page }) => {
    await setUp(page);
    await page.getByRole('button', { name: 'Save for later' }).click();
    expect(await log(page)).toEqual(['save']);
  });

  test('Cmd/Ctrl-click and middle-click open the link in a new tab', async ({ page }) => {
    await setUp(page);
    await page.locator('#summary').click({ modifiers: ['ControlOrMeta'] });
    expect(await log(page)).toEqual(['open /articles/why _blank']);
    await page.locator('#summary').click({ button: 'middle' });
    expect(await log(page)).toEqual(['open /articles/why _blank', 'open /articles/why _blank']);
  });
});
