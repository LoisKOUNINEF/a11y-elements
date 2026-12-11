import { expect, test, type Page } from '@playwright/test';

/**
 * `<a11y-popover>` in real engines. It runs on `A11yAnchoredOverlayElement`, shared with the
 * dropdown, tooltip and context menu: positioning (flip, clamp, follow scroll) needs real layout.
 * Anchors get focus from `focus()`, never Tab: WebKit's Tab skips buttons.
 */

async function setUp(page: Page, html: string): Promise<void> {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-popover'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

const setOpen = (page: Page, open: boolean) =>
  page.evaluate((value) => ((document.getElementById('pop') as HTMLElement & { open: boolean }).open = value), open);

const rect = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const r = document.querySelector(sel)!.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  }, selector);

const WRAPPER = '.a11y-popover-wrapper';

/** Opens it and waits for the end of its open animation (it starts at `scale(0.97)`), so rects are final. */
async function openSettled(page: Page): Promise<void> {
  await setOpen(page, true);
  await expect
    .poll(() => page.evaluate((sel) => getComputedStyle(document.querySelector(sel)!).transform, WRAPPER))
    .toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
}

test.describe('a11y-popover positioning', () => {
  test('opens below its anchor by default, offset by 8px', async ({ page }) => {
    await setUp(page, `<button id="a" style="position:fixed;top:50px;left:300px">Info</button><a11y-popover id="pop" anchor="a"><p>Details</p></a11y-popover>`);
    await openSettled(page);
    await expect(page.locator(WRAPPER)).toHaveAttribute('data-placement', 'bottom');
    const [anchor, pop] = [await rect(page, '#a'), await rect(page, WRAPPER)];
    expect(Math.abs(pop.top - (anchor.bottom + 8))).toBeLessThan(1);
  });

  test('flips above an anchor at the bottom of the viewport', async ({ page }) => {
    await setUp(page, `<button id="a" style="position:fixed;bottom:10px;left:300px">Info</button><a11y-popover id="pop" anchor="a"><p>Details with<br>several<br>lines</p></a11y-popover>`);
    await openSettled(page);
    await expect(page.locator(WRAPPER)).toHaveAttribute('data-placement', 'top');
    const [anchor, pop] = [await rect(page, '#a'), await rect(page, WRAPPER)];
    expect(pop.bottom).toBeLessThanOrEqual(anchor.top); // above it, not over it (the exact gap: see below)
    expect(pop.top).toBeGreaterThanOrEqual(0);
  });

  test('stays inside the viewport for an anchor at its right edge', async ({ page }) => {
    await setUp(page, `<button id="a" style="position:fixed;top:50px;right:0">Info</button><a11y-popover id="pop" anchor="a"><p>A fairly long line of popover text</p></a11y-popover>`);
    await openSettled(page);
    const pop = await rect(page, WRAPPER);
    expect(pop.right).toBeLessThanOrEqual(800);
    expect(pop.left).toBeGreaterThanOrEqual(0);
  });

  // Positioned from its untransformed size: the opening scale(0.97) used to leave it a few pixels off
  // (~0.7px from the viewport edge instead of 8, ~4.5px from a flipped anchor instead of 8).
  test('keeps its offset from the viewport edge once open', async ({ page }) => {
    await setUp(page, `<button id="a" style="position:fixed;top:50px;right:0">Info</button><a11y-popover id="pop" anchor="a"><p>A fairly long line of popover text</p></a11y-popover>`);
    await openSettled(page);
    const pop = await rect(page, WRAPPER);
    expect(pop.right).toBeLessThanOrEqual(800 - 8 + 0.5);
  });

  test('keeps its offset from the anchor once flipped above it', async ({ page }) => {
    await setUp(page, `<button id="a" style="position:fixed;bottom:10px;left:300px">Info</button><a11y-popover id="pop" anchor="a"><p>Details with<br>several<br>lines</p></a11y-popover>`);
    await openSettled(page);
    const [anchor, pop] = [await rect(page, '#a'), await rect(page, WRAPPER)];
    expect(Math.abs(pop.bottom - (anchor.top - 8))).toBeLessThan(1);
  });

  test('follows its anchor when the page scrolls', async ({ page }) => {
    await setUp(page, `<div style="height:200px"></div><button id="a">Info</button><div style="height:2000px"></div><a11y-popover id="pop" anchor="a"><p>Details</p></a11y-popover>`);
    await setOpen(page, true);
    await page.evaluate(() => window.scrollTo(0, 100));
    await expect
      .poll(async () => {
        const [anchor, pop] = [await rect(page, '#a'), await rect(page, WRAPPER)];
        return Math.round(pop.top - anchor.bottom);
      })
      .toBe(8);
  });
});

test.describe('a11y-popover behavior', () => {
  test('interactive: a named dialog that takes focus, traps Tab, and gives focus back on Escape', async ({ page }) => {
    await setUp(
      page,
      `<button id="a">Info</button>
       <a11y-popover id="pop" anchor="a" interactive><h2>Shipping</h2><input id="one" aria-label="One"><input id="two" aria-label="Two"></a11y-popover>`,
    );
    await page.locator('#a').focus();
    await setOpen(page, true);
    await expect(page.getByRole('dialog', { name: 'Shipping' })).toBeVisible();
    await expect(page.locator('#one')).toBeFocused();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('.a11y-popover-wrapper'))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(page.locator(WRAPPER)).toHaveCount(0);
    await expect(page.locator('#a')).toBeFocused();
  });

  test('not interactive: a region named by its anchor; focus stays; outside click closes, inside does not', async ({ page }) => {
    await setUp(page, `<button id="a">Info</button><input id="elsewhere" aria-label="Elsewhere"><a11y-popover id="pop" anchor="a"><p>Details</p></a11y-popover>`);
    await page.locator('#a').focus();
    await setOpen(page, true);
    await expect(page.getByRole('region', { name: 'Info' })).toBeVisible();
    await expect(page.locator('#a')).toBeFocused();
    await page.waitForTimeout(50); // the outside-click listener is bound on the next tick
    await page.getByText('Details').click();
    await expect(page.locator(WRAPPER)).toBeVisible();
    await page.locator('#elsewhere').click();
    await expect(page.locator(WRAPPER)).toHaveCount(0);
    await expect(page.locator('#elsewhere')).toBeFocused(); // not pulled back to the anchor
  });

  test('Escape closes a non-interactive popover too', async ({ page }) => {
    await setUp(page, `<button id="a">Info</button><a11y-popover id="pop" anchor="a" label="Help"><p>Details</p></a11y-popover>`);
    await page.locator('#a').focus();
    await setOpen(page, true);
    await expect(page.getByRole('region', { name: 'Help' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator(WRAPPER)).toHaveCount(0);
  });
});

test.describe('a11y-popover placement in right-to-left text', () => {
  const PAGE = (placement: string) =>
    `<div dir="rtl"><button id="a" style="position:fixed;top:50px;left:300px;width:200px">مثال</button></div>` +
    `<a11y-popover id="pop" anchor="a" placement="${placement}"><p>Details</p></a11y-popover>`;

  test('-start lines up the right edges', async ({ page }) => {
    await setUp(page, PAGE('bottom-start'));
    await openSettled(page);
    const [anchor, pop] = [await rect(page, '#a'), await rect(page, WRAPPER)];
    expect(Math.abs(pop.right - anchor.right)).toBeLessThan(1);
  });

  test('-end lines up the left edges', async ({ page }) => {
    await setUp(page, PAGE('bottom-end'));
    await openSettled(page);
    const [anchor, pop] = [await rect(page, '#a'), await rect(page, WRAPPER)];
    expect(Math.abs(pop.left - anchor.left)).toBeLessThan(1);
  });

  test('an unknown placement opens below', async ({ page }) => {
    await setUp(page, PAGE('bottm'));
    await openSettled(page);
    await expect(page.locator(WRAPPER)).toHaveAttribute('data-placement', 'bottom');
  });
});
