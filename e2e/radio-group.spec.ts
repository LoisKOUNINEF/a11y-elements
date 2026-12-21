import { expect, test, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-radio-group'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

const GROUP = (style = '') => `
  <a11y-radio-group legend="Theme" style="${style}">
    <label class="a11y-radio-group__option"><input class="a11y-radio__input" type="radio" name="t" value="system" checked> System</label>
    <label class="a11y-radio-group__option"><input class="a11y-radio__input" type="radio" name="t" value="light"> Light</label>
    <label class="a11y-radio-group__option"><input class="a11y-radio__input" type="radio" name="t" value="dark"> Dark</label>
  </a11y-radio-group>`;

/** Boxes of the legend and of each option label, in document order. */
const boxes = (page: Page) =>
  page.evaluate(() => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    return {
      legend: box(document.querySelector('legend')!),
      options: [...document.querySelectorAll('.a11y-radio-group__option')].map(box),
    };
  });

test.describe('radio-group direction', () => {
  test('stacks the options in a column by default', async ({ page }) => {
    await setUp(page, GROUP());
    const { legend, options } = await boxes(page);
    expect(options[0].top).toBeGreaterThanOrEqual(legend.bottom);
    expect(options[1].top).toBeGreaterThanOrEqual(options[0].bottom);
    expect(options[2].top).toBeGreaterThanOrEqual(options[1].bottom);
  });

  test('--a11y-radio-group-direction: row puts the options on one line, the legend above', async ({ page }) => {
    await setUp(page, GROUP('--a11y-radio-group-direction: row'));
    const { legend, options } = await boxes(page);
    for (const option of options) expect(option.top).toBeGreaterThanOrEqual(legend.bottom);
    expect(options[1].top).toBe(options[0].top);
    expect(options[2].top).toBe(options[0].top);
    expect(options[1].left).toBeGreaterThan(options[0].right);
    expect(options[2].left).toBeGreaterThan(options[1].right);
  });

  test('--a11y-radio-group-wrap: wrap lets a narrow row break onto another line', async ({ page }) => {
    await setUp(page, `<div style="width: 9rem">${GROUP('--a11y-radio-group-direction: row; --a11y-radio-group-wrap: wrap')}</div>`);
    const { options } = await boxes(page);
    expect(options[2].top).toBeGreaterThan(options[0].top);
  });

  test('arrow keys still move between the radios in a row', async ({ page }) => {
    await setUp(page, GROUP('--a11y-radio-group-direction: row'));
    await page.getByRole('radio', { name: 'System' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: 'Light' })).toBeFocused();
    await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  });
});
