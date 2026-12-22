import { expect, test, type Page } from '@playwright/test';

/**
 * `<a11y-floating>` in real engines: real clicks, keys, focus, transitions and scrolling.
 * Focus is moved with `focus()` or by expanding, never with Tab from outside: WebKit's Tab skips buttons.
 */

async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-floating') && !!customElements.get('a11y-drawer'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
  await page.waitForFunction(() => [...document.querySelectorAll('a11y-floating')].every((el) => el.parentElement?.classList.contains('a11y-floating-stack')));
}

const activeClass = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.className ?? '');
const activeId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? '');

test.describe('a11y-floating', () => {
  test('instances in one corner share a stack; another position gets its own', async ({ page }) => {
    await setUp(
      page,
      `<a11y-floating label="One"><p>One</p></a11y-floating>
       <a11y-floating label="Two"><p>Two</p></a11y-floating>
       <a11y-floating label="Three" position="top-left"><p>Three</p></a11y-floating>`,
    );
    await expect(page.locator('.a11y-floating-stack')).toHaveCount(2);
    await expect(page.locator('.a11y-floating-stack[data-position="bottom-right"] > a11y-floating')).toHaveCount(2);
    await expect(page.locator('.a11y-floating-stack[data-position="top-left"] > a11y-floating')).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'One' })).toBeVisible();
  });

  test('controls mode: the button toggles a drawer and follows its state', async ({ page }) => {
    await setUp(
      page,
      `<a11y-floating controls="nav"><button>Menu</button></a11y-floating>
       <a11y-drawer id="nav"><h2>Nav</h2><input aria-label="Search"></a11y-drawer>`,
    );
    const trigger = page.getByRole('button', { name: 'Menu' });
    await expect(trigger).toHaveAttribute('aria-controls', 'nav');
    await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.click();
    await expect(page.locator('#nav')).toHaveAttribute('open', '');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#nav')).not.toHaveAttribute('open', '');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('controls mode: a drawer rendered later, and a button re-rendered, are wired when they appear', async ({ page }) => {
    await setUp(page, `<a11y-floating controls="nav"><button>Menu</button></a11y-floating>`);
    const trigger = page.getByRole('button', { name: 'Menu' });
    await expect(trigger).not.toHaveAttribute('aria-controls');
    await page.evaluate(() => {
      // A framework mounting the drawer later (a lazy route).
      setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<a11y-drawer id="nav"><h2>Nav</h2><input aria-label="Search"></a11y-drawer>'), 10);
    });
    await expect(trigger).toHaveAttribute('aria-controls', 'nav');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.click();
    await expect(page.locator('#nav')).toHaveAttribute('open', '');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#nav')).not.toHaveAttribute('open', '');

    // The framework re-renders the button as a new element.
    await page.evaluate(() => {
      document.querySelector('a11y-floating')!.innerHTML = '<button>Menu</button>';
    });
    await expect(trigger).toHaveAttribute('aria-controls', 'nav');
    await trigger.click();
    await expect(page.locator('#nav')).toHaveAttribute('open', '');
  });

  test('expandable: the launcher expands, Escape collapses back to it', async ({ page }) => {
    await setUp(page, `<a11y-floating expandable label="Help"><h2>Need help?</h2><input aria-label="Search"></a11y-floating>`);
    const launcher = page.locator('.a11y-floating-launcher');
    const panel = page.getByRole('dialog', { name: 'Need help?' });
    await expect(launcher).toHaveText('Help');
    await expect(panel).toBeHidden();
    await launcher.click();
    await expect(panel).toBeVisible();
    await expect(launcher).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByLabel('Search')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    expect(await activeClass(page)).toContain('a11y-floating-launcher');
  });

  test('expandable: an outside click collapses, a click inside does not, × does', async ({ page }) => {
    await setUp(page, `<a11y-floating expandable label="Help"><h2>Need help?</h2><input aria-label="Search"></a11y-floating>`);
    const launcher = page.locator('.a11y-floating-launcher');
    const panel = page.locator('.a11y-floating-panel');
    await launcher.click();
    await expect(panel).toBeVisible();
    await page.getByRole('heading', { name: 'Need help?' }).click();
    await expect(launcher).toHaveAttribute('aria-expanded', 'true');
    await page.mouse.click(10, 10); // empty page space
    await expect(panel).toBeHidden();

    await launcher.click();
    await expect(panel).toBeVisible();
    await page.locator('.a11y-floating-panel-close').click();
    await expect(panel).toBeHidden();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
  });

  test('expandable with trap-focus: Tab stays in the panel', async ({ page }) => {
    await setUp(
      page,
      `<input id="before" aria-label="Before">
       <a11y-floating expandable trap-focus label="Help"><h2>Help</h2><input id="a" aria-label="A"><input id="b" aria-label="B"></a11y-floating>`,
    );
    await page.locator('.a11y-floating-launcher').click();
    expect(await activeId(page)).toBe('a');
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('.a11y-floating-panel'))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('.a11y-floating-panel')).toBeHidden();
  });

  test('dismiss animates out, hides, and returns focus to where it came from', async ({ page }) => {
    await setUp(page, `<input id="origin" aria-label="Origin"><a11y-floating dismissible label="Tip"><p>Hi</p></a11y-floating>`);
    await page.locator('#origin').focus();
    await page.locator('.a11y-floating-dismiss').focus();
    await expect(page.locator('.a11y-floating-dismiss')).toHaveAttribute('aria-label', 'Dismiss');
    await page.keyboard.press('Enter');
    await expect(page.locator('a11y-floating')).toBeHidden();
    await expect(page.locator('a11y-floating')).toHaveAttribute('hidden', '');
    await expect(page.locator('#origin')).toBeFocused();
    await page.evaluate(() => (document.querySelector('a11y-floating') as HTMLElement & { show(): void }).show());
    await expect(page.locator('a11y-floating')).toBeVisible();
  });

  test('hide-on-scroll: scrolls away going down, comes back going up', async ({ page }) => {
    await setUp(page, `<div style="height: 3000px"></div><a11y-floating hide-on-scroll label="Tip"><p>Hi</p></a11y-floating>`);
    const el = page.locator('a11y-floating');
    await page.evaluate(() => window.scrollTo(0, 600));
    await expect(el).toHaveClass(/a11y-floating--scrolled-away/);
    await page.evaluate(() => window.scrollTo(0, 200));
    await expect(el).not.toHaveClass(/a11y-floating--scrolled-away/);
  });
});

test.describe('a11y-floating panel with a dropdown inside', () => {
  const markup = `<a11y-floating expandable label="Help"><h2>Help</h2><button id="d-trigger">Actions</button>
    <a11y-dropdown id="d" anchor="d-trigger"><button role="menuitem">Edit</button></a11y-dropdown></a11y-floating>`;

  test('a click on a dropdown item keeps the panel expanded', async ({ page }) => {
    await setUp(page, markup);
    await page.locator('.a11y-floating-launcher').click();
    await page.locator('#d-trigger').click();
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeHidden();
    await expect(page.locator('.a11y-floating-launcher')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.a11y-floating-panel')).toBeVisible();
  });

  test('Escape closes the dropdown first, then the panel', async ({ page }) => {
    await setUp(page, markup);
    await page.locator('.a11y-floating-launcher').click();
    await page.locator('#d-trigger').click();
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeHidden();
    await expect(page.locator('.a11y-floating-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.a11y-floating-panel')).toBeHidden();
  });
});

test.describe('a11y-floating panel on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: false, viewport: { width: 390, height: 700 } });

  test('a tap on empty page space collapses the panel', async ({ page }) => {
    await setUp(page, `<a11y-floating expandable label="Help" position="top-right"><h2>Help</h2><p>Hi</p></a11y-floating>`);
    await page.locator('.a11y-floating-launcher').tap();
    await expect(page.locator('.a11y-floating-panel')).toBeVisible();
    await page.waitForTimeout(50); // the outside-click listener is bound on the next tick
    await page.touchscreen.tap(10, 650);
    await expect(page.locator('.a11y-floating-panel')).toBeHidden();
  });
});
