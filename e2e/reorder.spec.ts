import { expect, test, type Page } from '@playwright/test';
import { loadPage } from './support.js';

test.describe('a11y-reorder', () => {
  /** A 4-item list whose listener re-renders `order` (rows replaced), logging every event. */
  async function setUpReorder(page: Page): Promise<void> {
    await loadPage(page, '');
    await page.evaluate(async () => {
      await import('/dist/browser/components/reorder/define.js' as string);
      const row = (k: string) =>
        `<li data-reorder-item="${k}" style="height:40px;list-style:none"><button data-reorder-handle style="touch-action:none">⋮⋮</button>` +
        ` <span data-reorder-label>${k}</span> <button data-reorder-move="up">↑</button><button data-reorder-move="down">↓</button></li>`;
      document.body.innerHTML = `<input id="before"><a11y-reorder label="List"><ul style="padding:0;margin:0">${['a', 'b', 'c', 'd'].map(row).join('')}</ul></a11y-reorder><input id="after">`;
      const el = document.querySelector('a11y-reorder')!;
      const log: string[] = ((window as unknown as { reorderLog: string[] }).reorderLog = []);
      for (const type of ['start', 'move', 'cancel', 'change']) {
        el.addEventListener(`a11y-reorder-${type}`, (e) => {
          const { order } = (e as CustomEvent).detail;
          log.push(`${type} ${order.join('')}`);
          if (type !== 'start') el.querySelector('ul')!.innerHTML = order.map(row).join('');
        });
      }
    });
  }

  const log = (page: Page) => page.evaluate(() => (window as unknown as { reorderLog: string[] }).reorderLog);
  const order = (page: Page) => page.evaluate(() => (document.querySelector('a11y-reorder') as HTMLElement & { order: string[] }).order);
  const handle = (page: Page, key: string) => page.locator(`[data-reorder-item="${key}"] [data-reorder-handle]`);

  /** Presses the handle and moves the mouse by `dy` in small steps, without releasing. */
  async function dragBy(page: Page, key: string, dy: number): Promise<void> {
    const box = (await handle(page, key).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + dy, { steps: 8 });
  }

  test('a mouse drag past two items moves it there, leaving nothing behind', async ({ page }) => {
    await setUpReorder(page);
    await dragBy(page, 'a', 100); // rows are 40px: well past c's middle (+90), short of d's (+130)
    await expect(page.locator('.a11y-reorder-dragging')).toHaveCount(1);
    await page.mouse.up();
    expect(await log(page)).toEqual(['start abcd', 'change bcad']);
    expect(await order(page)).toEqual(['b', 'c', 'a', 'd']);
    await expect(page.locator('.a11y-reorder-dragging')).toHaveCount(0);
    await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0); // the release's click isn't a pick-up
    expect(await page.evaluate(() => [...document.querySelectorAll('li')].every((li) => !li.style.transform))).toBe(true);
  });

  test('Escape mid-drag cancels it', async ({ page }) => {
    await setUpReorder(page);
    await dragBy(page, 'b', 60);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    expect(await log(page)).toEqual(['start abcd', 'cancel abcd']);
    expect(await order(page)).toEqual(['a', 'b', 'c', 'd']);
    expect(await page.evaluate(() => [...document.querySelectorAll('li')].every((li) => !li.style.transform))).toBe(true);
  });

  test('keyboard: Space picks up, arrows move, Space drops, with focus kept on the re-rendered handle', async ({ page }) => {
    await setUpReorder(page);
    await handle(page, 'a').focus();
    await page.keyboard.press('Space');
    await expect(handle(page, 'a')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(handle(page, 'a')).toBeFocused();
    await page.keyboard.press('Space');
    expect(await log(page)).toEqual(['start abcd', 'move bacd', 'move bcad', 'change bcad']);
    await expect(handle(page, 'a')).toBeFocused();
    await expect(handle(page, 'a')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.a11y-live-announcer[role="status"]')).toContainText('a dropped at position 3 of 4.');
  });

  test('keyboard: Escape cancels, Tab away drops', async ({ page }) => {
    await setUpReorder(page);
    await handle(page, 'b').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    expect(await order(page)).toEqual(['a', 'b', 'c', 'd']);
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    expect(await log(page)).toEqual(['start abcd', 'move bacd', 'cancel abcd', 'start abcd', 'move acbd', 'change acbd']);
    await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
  });

  test('move buttons move an item to the top, then hand focus to its other button', async ({ page }) => {
    await setUpReorder(page);
    const up = () => page.locator('[data-reorder-item="c"] [data-reorder-move="up"]');
    await up().click();
    await up().click();
    expect(await order(page)).toEqual(['c', 'a', 'b', 'd']);
    await expect(up()).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('[data-reorder-item="c"] [data-reorder-move="down"]')).toBeFocused();
    await up().click({ force: true }); // at the top: ignored (Playwright counts aria-disabled as disabled)
    expect(await log(page)).toEqual(['change acbd', 'change cabd']);
  });

  test('a press that moves less than the threshold is a click: it picks the item up', async ({ page }) => {
    await setUpReorder(page);
    await dragBy(page, 'c', 2);
    await page.mouse.up();
    await expect(handle(page, 'c')).toHaveAttribute('aria-pressed', 'true');
    expect(await log(page)).toEqual(['start abcd']);
  });

  test('a scroll mid-drag keeps the item under the pointer and drops it where the pointer is', async ({ page }) => {
    await setUpReorder(page);
    await page.evaluate(() => (document.body.style.paddingBottom = '2000px'));
    const box = (await handle(page, 'a').boundingBox())!;
    const pointerY = box.y + box.height / 2 + 10;
    await dragBy(page, 'a', 10);
    // The page moves 80px under a still pointer: rows are 40px, so it's now past c's middle, short of d's.
    await page.evaluate(() => window.scrollBy(0, 80));
    const centerOf = () =>
      page.evaluate(() => {
        const rect = document.querySelector('[data-reorder-item="a"]')!.getBoundingClientRect();
        return rect.top + rect.height / 2;
      });
    await expect.poll(async () => Math.abs((await centerOf()) - pointerY)).toBeLessThan(15);
    await page.mouse.move(box.x + box.width / 2, pointerY + 2, { steps: 2 });
    expect(Math.abs((await centerOf()) - (pointerY + 2))).toBeLessThan(15);
    await page.mouse.up();
    expect(await order(page)).toEqual(['b', 'c', 'a', 'd']);
  });
});
