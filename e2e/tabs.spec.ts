import { expect, test, type Page } from '@playwright/test';

/** Loads the page (with `hash` in its URL) with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string, hash = ''): Promise<void> {
  await page.goto(`/e2e/page.html${hash}`);
  await page.waitForFunction(() => !!customElements.get('a11y-tabs'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

const TABS = (attrs = '') => `
  <a href="#install" id="to-install">How to install</a>
  <a11y-tabs label="Projects" ${attrs}>
    <div data-tablist>
      <button data-tab="tools">Tools</button>
      <button data-tab="apps">Apps</button>
      <button data-tab="docs">Docs</button>
    </div>
    <section data-panel="tools">Tools panel</section>
    <section data-panel="apps">Apps panel <div style="height: 2000px"></div><p id="install">Install steps</p></section>
    <section data-panel="docs">Docs panel</section>
  </a11y-tabs>`;

const tab = (page: Page, name: string) => page.getByRole('tab', { name });

test.describe('tabs', () => {
  test('an aria-disabled tab is reached by the arrows but never selected; a disabled one is skipped', async ({ page }) => {
    await setUp(page, TABS());
    await page.evaluate(() => {
      document.querySelector('[data-tab="apps"]')!.setAttribute('aria-disabled', 'true');
    });
    await tab(page, 'Tools').click();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Apps')).toBeFocused();
    await expect(tab(page, 'Tools')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Tools panel')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Docs')).toHaveAttribute('aria-selected', 'true');

    await page.evaluate(() => {
      const apps = document.querySelector('[data-tab="apps"]')!;
      apps.removeAttribute('aria-disabled');
      apps.setAttribute('disabled', '');
    });
    await page.keyboard.press('ArrowLeft');
    await expect(tab(page, 'Tools')).toBeFocused(); // a natively disabled tab can't take focus
  });

  test('arrow keys move the selection and show its panel', async ({ page }) => {
    await setUp(page, TABS());
    await tab(page, 'Tools').click();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Apps')).toBeFocused();
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Apps panel')).toBeVisible();
    await expect(page.getByText('Tools panel')).toBeHidden();
    await page.keyboard.press('End');
    await expect(tab(page, 'Docs')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(tab(page, 'Tools')).toHaveAttribute('aria-selected', 'true');
  });

  test('vertical tabs use Up/Down', async ({ page }) => {
    await setUp(page, TABS('orientation="vertical"'));
    await tab(page, 'Tools').click();
    await page.keyboard.press('ArrowRight'); // not this orientation's key
    await expect(tab(page, 'Tools')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowUp');
    await expect(tab(page, 'Tools')).toHaveAttribute('aria-selected', 'true');
  });

  test('right-to-left text mirrors Left/Right', async ({ page }) => {
    await setUp(page, `<div dir="rtl">${TABS()}</div>`);
    await tab(page, 'Tools').click();
    await page.keyboard.press('ArrowLeft');
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Tools')).toHaveAttribute('aria-selected', 'true');
  });

  test("the page's hash selects the panel holding its target", async ({ page }) => {
    await setUp(page, TABS(), '#install');
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Install steps')).toBeVisible();
  });

  test("a hash target added later still selects its panel and is scrolled to", async ({ page }) => {
    await setUp(page, TABS().replace('<p id="install">Install steps</p>', ''), '#install');
    await expect(tab(page, 'Tools')).toHaveAttribute('aria-selected', 'true');
    await page.evaluate(() => {
      document.querySelector('[data-panel="apps"]')!.insertAdjacentHTML('beforeend', '<p id="install">Install steps</p>');
    });
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Install steps')).toBeInViewport();
  });

  test('a same-page link into a hidden panel selects that panel', async ({ page }) => {
    await setUp(page, TABS());
    await expect(tab(page, 'Tools')).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('link', { name: 'How to install' }).click();
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Install steps')).toBeInViewport();
  });

  test("a link with this page's path (/page#id) into a hidden panel selects that panel first", async ({ page }) => {
    await setUp(page, TABS().replace('href="#install"', 'href="/e2e/page.html#install"'));
    await page.getByRole('link', { name: 'How to install' }).click();
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Install steps')).toBeInViewport();
  });

  test('a same-page link inside a shadow root into a hidden panel selects that panel first', async ({ page }) => {
    await setUp(page, TABS().replace('<a href="#install" id="to-install">How to install</a>', '<div id="shadow-host"></div>'));
    await page.evaluate(() => {
      const root = document.getElementById('shadow-host')!.attachShadow({ mode: 'open' });
      root.innerHTML = '<a href="#install">How to install</a>';
    });
    await page.getByRole('link', { name: 'How to install' }).click();
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Install steps')).toBeInViewport();
  });

  test('a hash change selects the panel holding its target', async ({ page }) => {
    await setUp(page, TABS());
    await page.evaluate(() => {
      location.hash = '#install';
    });
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Install steps')).toBeVisible();
  });

  test("moving the element doesn't re-apply the page's hash over the user's choice", async ({ page }) => {
    await setUp(page, TABS(), '#install');
    await expect(tab(page, 'Apps')).toHaveAttribute('aria-selected', 'true');
    await tab(page, 'Docs').click();
    await page.evaluate(() => {
      const holder = document.createElement('div');
      document.body.append(holder);
      holder.append(document.querySelector('a11y-tabs')!);
    });
    await page.waitForTimeout(100);
    await expect(tab(page, 'Docs')).toHaveAttribute('aria-selected', 'true');
  });
});
