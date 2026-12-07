import { expect, test, type Page } from '@playwright/test';

/**
 * The live regions at the end of <body> (announce()'s, the toast and banner
 * regions) must stay in the browser's accessibility tree while a modal or
 * the blocking loader makes the rest of the page inert, and an open modal
 * dialog owns them (aria-owns) for screen readers that ignore everything
 * outside an aria-modal dialog. Chromium only: it's the one engine whose
 * accessibility tree Playwright can read (over the DevTools protocol).
 * What screen readers actually say is checked by hand: e2e/screen-readers.html.
 */
test.skip(({ browserName }) => browserName !== 'chromium', 'reads the accessibility tree over CDP');

interface AXNode {
  ignored?: boolean;
  role?: { value?: string };
  name?: { value?: string };
}

async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-modal'));
  await page.evaluate((markup) => (document.body.innerHTML = markup), html);
}

/** Whether `text` is in the accessibility tree, and not ignored. */
async function exposed(page: Page, text: string): Promise<boolean> {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as { nodes: AXNode[] };
  await cdp.detach();
  return nodes.some((n) => !n.ignored && n.role?.value === 'StaticText' && (n.name?.value ?? '').includes(text));
}

const call = (page: Page, fn: 'announce' | 'notify', message: string) =>
  page.evaluate(
    async ({ fn, message }) => {
      const m = await import('/dist/browser/all.js' as string);
      m[fn](message);
    },
    { fn, message },
  );

const ownedIds = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => (el.getAttribute('aria-owns') ?? '').split(/\s+/).filter(Boolean));

test('with a modal open, announce() and toasts stay exposed, owned by the dialog', async ({ page }) => {
  await setUp(page, '<main><p>Behind the modal</p></main><a11y-modal open><h2>Dialog</h2><button>OK</button></a11y-modal>');
  await call(page, 'announce', 'Announced while open');
  await call(page, 'notify', 'Toast while open');

  await expect.poll(() => exposed(page, 'Announced while open')).toBe(true);
  await expect.poll(() => exposed(page, 'Toast while open')).toBe(true);
  expect(await exposed(page, 'Behind the modal')).toBe(false);

  const regionIds = await page.locator('.a11y-live-announcer, a11y-snackbar').evaluateAll((els) => els.map((el) => el.id));
  expect(regionIds.every(Boolean)).toBe(true);
  expect((await ownedIds(page, '.a11y-modal-wrapper')).sort()).toEqual([...regionIds].sort());
});

test('a nested modal takes the ownership, and gives it back when it closes', async ({ page }) => {
  await setUp(page, '<a11y-modal id="lower" open><h2>Lower</h2><button>OK</button></a11y-modal><a11y-modal id="upper"><h2>Upper</h2><button>OK</button></a11y-modal>');
  await call(page, 'announce', 'Hello');
  await page.evaluate(() => ((document.getElementById('upper') as HTMLElement & { open: boolean }).open = true));

  const lowerWrapper = '.a11y-modal-wrapper:has(#lower)';
  const upperWrapper = '.a11y-modal-wrapper:has(#upper)';
  await expect.poll(() => ownedIds(page, upperWrapper)).toHaveLength(1);
  expect(await ownedIds(page, lowerWrapper)).toEqual([]);

  await page.evaluate(() => ((document.getElementById('upper') as HTMLElement & { open: boolean }).open = false));
  await expect.poll(() => ownedIds(page, lowerWrapper)).toHaveLength(1);

  await page.evaluate(() => ((document.getElementById('lower') as HTMLElement & { open: boolean }).open = false));
  await expect.poll(() => page.locator('[aria-owns]').count()).toBe(0);
});

test('under the blocking loader, announce() stays exposed, with no aria-owns', async ({ page }) => {
  await setUp(page, '<main><p>Behind the loader</p></main><a11y-blocking-loader message="Saving" open></a11y-blocking-loader>');
  await call(page, 'announce', 'Announced under the loader');
  await expect.poll(() => exposed(page, 'Announced under the loader')).toBe(true);
  expect(await exposed(page, 'Behind the loader')).toBe(false);
  expect(await page.locator('[aria-owns]').count()).toBe(0);
});
