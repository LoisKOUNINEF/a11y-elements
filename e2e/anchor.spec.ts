import { expect, test, type Locator, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-anchor'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

/** The polite announcer's text: batched messages end with the latest one. */
const announced = (page: Page) =>
  page.evaluate(() => (document.querySelector('.a11y-live-announcer[role="status"]')?.textContent ?? '').replace(/\u00a0/g, '')); // repeats are padded with no-break spaces

const hash = (page: Page) => page.evaluate(() => location.hash);

const PAGE = `
  <input id="before" aria-label="Before">
  <a11y-anchor><a href="#details">Jump to details</a></a11y-anchor>
  <div style="height: 3000px"></div>
  <section id="details"><h2>Shipping details</h2><p>…</p></section>
  <div style="height: 1000px"></div>`;

test.describe('anchor', () => {
  test('a same-page jump scrolls to the target, focuses it, updates the URL and announces it', async ({ page }) => {
    await setUp(page, PAGE);
    await page.getByRole('link', { name: 'Jump to details' }).click();
    await expect.poll(() => announced(page)).toMatch(/(^|\. )Navigated to Shipping details$/);
    const target = page.locator('#details');
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
    expect(await hash(page)).toBe('#details');

    // Tab continues from the target, not from the link.
    await page.getByLabel('Before').evaluate((el) => el.remove());
    await page.evaluate(() => document.getElementById('details')!.insertAdjacentHTML('beforeend', '<input id="after" aria-label="After">'));
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('After')).toBeFocused();
  });

  test('Back returns to the previous URL', async ({ page }) => {
    await setUp(page, PAGE);
    await page.getByRole('link', { name: 'Jump to details' }).click();
    expect(await hash(page)).toBe('#details');
    await page.evaluate(() => history.back());
    await expect.poll(() => hash(page)).toBe('');
  });

  test('Space does not follow the link, as on any link', async ({ page }) => {
    await setUp(page, PAGE);
    const link = page.getByRole('link', { name: 'Jump to details' });
    await link.focus();
    await page.keyboard.press('Space');
    await expect(link).toBeFocused();
    expect(await hash(page)).toBe('');
  });

  test("the target's own tabindex is put back once it loses focus", async ({ page }) => {
    await setUp(
      page,
      PAGE.replace('<section id="details">', '<section id="details" tabindex="0">').replace(
        '<section id="details"',
        '<a11y-anchor><a href="#plain">Jump to plain</a></a11y-anchor><div id="plain">Plain</div><section id="details"',
      ),
    );
    const details = page.locator('#details');
    await page.getByRole('link', { name: 'Jump to details' }).click();
    await expect(details).toBeFocused();
    await expect(details).toHaveAttribute('tabindex', '-1');
    await page.getByLabel('Before').focus();
    await expect(details).toHaveAttribute('tabindex', '0');

    const plain = page.locator('#plain');
    await page.getByRole('link', { name: 'Jump to plain' }).click();
    await expect(plain).toBeFocused();
    await page.getByLabel('Before').focus();
    await expect(plain).not.toHaveAttribute('tabindex');
  });

  test('a link to a missing target is left to the browser, without an announcement', async ({ page }) => {
    await setUp(page, PAGE.replace('href="#details"', 'href="#nowhere"'));
    await page.getByRole('link', { name: 'Jump to details' }).click();
    await expect.poll(() => hash(page)).toBe('#nowhere'); // the browser's own jump
    await page.waitForTimeout(300);
    expect(await announced(page)).not.toMatch(/Navigated/);
  });

  test('a new-tab link gets noopener noreferrer and says it opens a new tab', async ({ page }) => {
    await setUp(page, '<a11y-anchor><a href="https://example.com/" target="_blank" rel="external">External site</a></a11y-anchor>');
    const link = page.getByRole('link', { name: 'External site (opens in new tab)' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('rel', 'external noopener noreferrer');
  });
});

test.describe('anchor: the new-tab name', () => {
  /**
   * The engine's own accessible name, from Chromium's accessibility tree. Playwright's
   * `getByRole({ name })` uses its own computation instead.
   */
  async function axName(page: Page, link: Locator): Promise<string | undefined> {
    await link.evaluate((el) => {
      (window as unknown as { probe: Element }).probe = el;
    });
    const cdp = await page.context().newCDPSession(page);
    const { result } = await cdp.send('Runtime.evaluate', { expression: 'window.probe' });
    const { node } = await cdp.send('DOM.describeNode', { objectId: result.objectId });
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { backendNodeId: node.backendNodeId, fetchRelatives: false });
    return nodes[0]?.name?.value as string | undefined;
  }

  const LINKS = `
    <h2 id="card-title">Release notes</h2>
    <a11y-anchor><a id="text" href="https://x.example/" target="_blank">Docs <abbr title="Application">API</abbr></a></a11y-anchor>
    <a11y-anchor><a id="image" href="https://x.example/m" target="_blank"><img alt="Mastodon" width="16" height="16" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a></a11y-anchor>
    <a11y-anchor><a id="labelled" href="https://x.example/r" target="_blank" aria-labelledby="card-title">Read</a></a11y-anchor>
    <a11y-anchor><a id="own" href="https://x.example/o" target="_blank" aria-label="Own label">x</a></a11y-anchor>`;

  const EXPECTED = {
    text: 'Docs API (opens in new tab)',
    image: 'Mastodon (opens in new tab)',
    labelled: 'Release notes (opens in new tab)',
    own: 'Own label (opens in new tab)',
  };

  test('text, image, aria-labelledby and aria-label links each keep their own name, plus the suffix', async ({ page, browserName }) => {
    await setUp(page, LINKS);
    for (const name of Object.values(EXPECTED)) await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
    if (browserName !== 'chromium') return;
    for (const [id, name] of Object.entries(EXPECTED)) {
      expect(await axName(page, page.locator(`#${id}`))).toBe(name);
    }
  });

  test('the name follows link text a framework edits in place', async ({ page, browserName }) => {
    await setUp(page, LINKS);
    await page.evaluate(() => {
      (document.getElementById('text')!.firstChild as Text).data = 'Guide ';
    });
    await expect(page.getByRole('link', { name: 'Guide API (opens in new tab)', exact: true })).toBeVisible();
    if (browserName === 'chromium') expect(await axName(page, page.locator('#text'))).toBe('Guide API (opens in new tab)');
  });

  test('a link inside an open modal keeps the suffix while the page behind is inert', async ({ page, browserName }) => {
    await setUp(page, `
      <main><p>Page</p></main>
      <a11y-modal id="m"><h2>Links</h2><a11y-anchor><a id="in-modal" href="https://x.example/" target="_blank">Docs</a></a11y-anchor></a11y-modal>`);
    await page.evaluate(() => (document.getElementById('m') as HTMLElement & { show(): void }).show());
    await expect(page.locator('main')).toHaveAttribute('inert', '');
    await expect(page.locator('.a11y-hidden-text')).not.toHaveAttribute('inert', '');
    await expect(page.getByRole('link', { name: 'Docs (opens in new tab)', exact: true })).toBeVisible();
    if (browserName === 'chromium') expect(await axName(page, page.locator('#in-modal'))).toBe('Docs (opens in new tab)');
  });

  for (const shadow of [false, true]) {
    test(`in a ${shadow ? 'shadow-DOM' : 'light-DOM'} widget, nothing is added inside the widget's markup`, async ({ page, browserName }) => {
      await page.goto('/e2e/widget.html');
      await page.waitForFunction(() => !!customElements.get('a11y-anchor'));
      await page.evaluate((useShadow) => {
        const host = document.createElement('my-widget');
        document.body.append(host);
        const root: ParentNode = useShadow ? host.attachShadow({ mode: 'open' }) : host;
        const mount = document.createElement('div');
        mount.className = 'mount';
        mount.innerHTML = '<a11y-anchor><a href="https://x.example/" target="_blank">Docs</a></a11y-anchor>';
        root.append(mount);
      }, shadow);
      await expect(page.getByRole('link', { name: 'Docs (opens in new tab)', exact: true })).toBeVisible();
      const where = await page.evaluate(() => {
        const host = document.querySelector('my-widget')!;
        const root = host.shadowRoot ?? host;
        return {
          inMount: !!root.querySelector('.mount .a11y-hidden-text'),
          inShadowRoot: !!host.shadowRoot && Array.from(host.shadowRoot.children).some((c) => c.classList.contains('a11y-hidden-text')),
          inBody: Array.from(document.body.children).some((c) => c.classList.contains('a11y-hidden-text')),
          mountHtml: root.querySelector('.mount')!.innerHTML,
        };
      });
      expect(where.inMount).toBe(false);
      expect(shadow ? where.inShadowRoot : where.inBody).toBe(true);
      expect(where.mountHtml).toMatch(/^<a11y-anchor><a [^>]+>Docs<\/a><\/a11y-anchor>$/);
      if (browserName === 'chromium') {
        expect(await axName(page, page.locator('my-widget a'))).toBe('Docs (opens in new tab)');
      }
    });
  }
});
