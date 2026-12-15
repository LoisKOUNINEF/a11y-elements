import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * `<a11y-tooltip portal="none">` in real engines: in a shadow root with the per-element
 * stylesheet adopted, and in light DOM under a widget's scoped reset with that stylesheet
 * compiled under the widget's tag. widget.html loads no global stylesheet, so any styling
 * comes from the scoped one. Keyboard focus comes from a key press then `focus()`: WebKit's
 * Tab skips buttons.
 */

const TOOLTIP_BG = 'rgb(17, 24, 39)'; // --a11y-tooltip-color-text's default, the tooltip's background

const SHADOW_CONTENT = `
  <p id="status">Selected: none</p>
  <div class="scroller" style="height: 120px; overflow: auto; border: 1px solid">
    <div style="height: 40px"></div>
    <button id="copy" aria-disabled="true" aria-describedby="status">Copy value</button>
    <a11y-tooltip anchor="copy" portal="none" placement="bottom">Type or paste JSON first.</a11y-tooltip>
    <div style="height: 400px"></div>
  </div>`;

async function setUpShadow(page: Page): Promise<void> {
  await page.goto('/e2e/widget.html');
  await page.waitForFunction(() => !!customElements.get('a11y-tooltip'));
  const css = await (await page.request.get('/dist/css/tooltip.css')).text();
  await page.evaluate(
    ([content, sheetText]) => {
      document.body.innerHTML = '<p>Page text</p><waxe-like></waxe-like>';
      const root = document.querySelector('waxe-like')!.attachShadow({ mode: 'open' });
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(sheetText);
      root.adoptedStyleSheets = [sheet];
      root.innerHTML = content;
    },
    [SHADOW_CONTENT, css],
  );
}

/** The light DOM widget: tooltip.css nested under the tag, behind a Nutin-style scoped reset. */
async function setUpLight(page: Page, body: string): Promise<void> {
  await page.goto('/e2e/widget.html');
  await page.waitForFunction(() => !!customElements.get('a11y-tooltip'));
  const css = await (await page.request.get('/dist/css/tooltip.css')).text();
  await page.evaluate(
    ([content, sheetText]) => {
      const style = document.createElement('style');
      style.textContent = `:is(my-widget) :where(*) { all: revert; }\nmy-widget {\n${sheetText}\n}`;
      document.head.append(style);
      document.body.innerHTML = `<my-widget>${content}</my-widget>`;
    },
    [body, css],
  );
}

const wrapperOf = (tooltip: Locator) => tooltip.locator('xpath=..');

async function hover(page: Page, target: Locator): Promise<void> {
  await target.hover();
  await expect(page.locator('[role="tooltip"]')).toBeVisible();
}

test.describe('a11y-tooltip portal="none"', () => {
  test('in a shadow root: stays there, styled, in the top layer, under its anchor', async ({ page }) => {
    await setUpShadow(page);
    const button = page.locator('#copy');
    const tooltip = page.locator('a11y-tooltip');
    await hover(page, button);

    const info = await tooltip.evaluate((el) => {
      const wrapper = el.parentElement!;
      const style = getComputedStyle(wrapper);
      return {
        inShadow: el.getRootNode() instanceof ShadowRoot,
        wrapperInShadow: wrapper.getRootNode() instanceof ShadowRoot,
        popoverOpen: wrapper.matches(':popover-open'),
        background: style.backgroundColor,
        borderWidth: style.borderTopWidth,
        margin: style.marginTop,
      };
    });
    expect(info).toEqual({ inShadow: true, wrapperInShadow: true, popoverOpen: true, background: TOOLTIP_BG, borderWidth: '0px', margin: '0px' });

    await expect.poll(async () => {
      const b = (await button.boundingBox())!;
      const t = (await wrapperOf(tooltip).boundingBox())!;
      return Math.round(t.y - (b.y + b.height));
    }).toBe(8);
  });

  test('describes its anchor, keeping its other aria-describedby tokens', async ({ page }) => {
    await setUpShadow(page);
    await expect(page.locator('#copy')).toHaveAccessibleDescription('Selected: none Type or paste JSON first.');
  });

  test('opens on keyboard focus of an aria-disabled anchor, and Escape closes it', async ({ page }) => {
    await setUpShadow(page);
    await page.keyboard.press('Shift');
    await page.locator('#copy').focus();
    await expect(page.locator('[role="tooltip"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="tooltip"]')).toBeHidden();
  });

  test('the pointer can move onto it (WCAG 1.4.13)', async ({ page }) => {
    await setUpShadow(page);
    await hover(page, page.locator('#copy'));
    await page.locator('[role="tooltip"]').hover();
    await page.waitForTimeout(300); // past hide-delay
    await expect(page.locator('[role="tooltip"]')).toBeVisible();
  });

  test('follows its anchor when a scroll container in the shadow root scrolls', async ({ page }) => {
    await setUpShadow(page);
    const button = page.locator('#copy');
    const wrapper = wrapperOf(page.locator('a11y-tooltip'));
    await hover(page, button);
    await page.locator('.scroller').evaluate((el) => (el.scrollTop = 20));
    await expect.poll(async () => {
      const b = (await button.boundingBox())!;
      const t = (await wrapper.boundingBox())!;
      return Math.round(t.y - (b.y + b.height));
    }).toBe(8);
  });

  test('is not clipped: shown past a short overflow: hidden, transformed container (top layer)', async ({ page }) => {
    await setUpLight(
      page,
      `<div class="clip" style="height: 40px; overflow: hidden; transform: translateZ(0)"><button id="b" aria-disabled="true">Format</button>
        <a11y-tooltip anchor="b" portal="none">Type or paste JSON first, then press Format again.</a11y-tooltip></div>`,
    );
    await hover(page, page.locator('#b'));
    const result = await page.locator('a11y-tooltip').evaluate((el) => {
      const container = el.closest(".clip")!.getBoundingClientRect();
      const box = el.parentElement!.getBoundingClientRect();
      const y = box.bottom - 2;
      const hit = document.elementFromPoint(box.left + box.width / 2, y);
      return { pastEdge: y > container.bottom, hit: !!hit && (hit === el || el.contains(hit)) };
    });
    expect(result).toEqual({ pastEdge: true, hit: true });
  });

  test('in light DOM under a scoped reset: styled by the sheet compiled under the widget tag', async ({ page }) => {
    await setUpLight(
      page,
      `<button id="b" aria-describedby="s">Copy</button><span id="s">Selected: none</span>
       <a11y-tooltip anchor="b" portal="none">Select an item first.</a11y-tooltip>`,
    );
    await hover(page, page.locator('#b'));
    const info = await page.locator('a11y-tooltip').evaluate((el) => ({
      inWidget: !!el.closest('my-widget'),
      background: getComputedStyle(el.parentElement!).backgroundColor,
      border: getComputedStyle(el.parentElement!).borderTopWidth,
    }));
    expect(info).toEqual({ inWidget: true, background: TOOLTIP_BG, border: '0px' });
    await expect(page.locator('#b')).toHaveAccessibleDescription('Selected: none Select an item first.');
  });

  test('empty: neither opens nor describes; filling it does both', async ({ page }) => {
    await setUpLight(page, `<button id="b">Copy</button><a11y-tooltip anchor="b" portal="none"></a11y-tooltip>`);
    const button = page.locator('#b');
    await expect(button).toHaveAccessibleDescription('');
    await button.hover();
    await page.waitForTimeout(500); // past show-delay
    await expect(page.locator('[role="tooltip"]')).toHaveCount(0);

    await page.locator('a11y-tooltip').evaluate((el) => (el.textContent = 'Select an item first.'));
    await expect(button).toHaveAccessibleDescription('Select an item first.');
    await page.mouse.move(0, 0);
    await hover(page, button);
  });

  test('axe finds nothing with the tooltip open in a shadow root', async ({ page }) => {
    await setUpShadow(page);
    await hover(page, page.locator('#copy'));
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test('without portal="none" it still moves to <body>', async ({ page }) => {
    await setUpLight(page, `<button id="b">Copy</button><a11y-tooltip anchor="b">Copies the value</a11y-tooltip>`);
    await expect.poll(() => page.locator('a11y-tooltip').evaluate((el) => el.parentElement === document.body)).toBe(true);
  });
});
