import { expect, test, type Page } from '@playwright/test';
import { loadPage } from './support.js';

/**
 * `<a11y-dropdown>` and `<a11y-context-menu>` with real keys, clicks and right-clicks.
 * Triggers get focus from `focus()`, never Tab: WebKit's Tab skips buttons.
 */

async function setUp(page: Page, html: string): Promise<void> {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-dropdown') && !!customElements.get('a11y-context-menu'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
    const w = window as unknown as { clicked: string[] };
    w.clicked = [];
    for (const item of document.querySelectorAll('[role="menuitem"]')) item.addEventListener('click', () => w.clicked.push(item.textContent!.trim()));
  }, html);
}

const clicked = (page: Page) => page.evaluate(() => (window as unknown as { clicked: string[] }).clicked);
const item = (page: Page, name: string) => page.getByRole('menuitem', { name });

const DROPDOWN = `<button id="actions">Actions</button>
  <a11y-dropdown anchor="actions">
    <div role="menuitem" aria-disabled="true">Archive</div>
    <div role="menuitem">Edit</div>
    <button role="menuitem" disabled>Share</button>
    <div role="menuitem">Delete</div>
  </a11y-dropdown>
  <input id="after" aria-label="After">`;

test.describe('dropdown with the keyboard', () => {
  test('Enter opens it on the first available item; arrows reach aria-disabled items, skip natively disabled ones, and wrap; Home/End', async ({ page }) => {
    await setUp(page, DROPDOWN);
    const trigger = page.locator('#actions');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, 'Edit')).toBeFocused(); // opens past the aria-disabled Archive
    await page.keyboard.press('ArrowUp');
    await expect(item(page, 'Archive')).toBeFocused(); // aria-disabled: focusable, so it can be found (APG)
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Edit')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Delete')).toBeFocused(); // Share is natively disabled
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Archive')).toBeFocused(); // wraps
    await page.keyboard.press('ArrowUp');
    await expect(item(page, 'Delete')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(item(page, 'Archive')).toBeFocused();
    await page.keyboard.press('End');
    await expect(item(page, 'Delete')).toBeFocused();
  });

  test('Enter and Space on an aria-disabled item run nothing and keep the menu open', async ({ page }) => {
    await setUp(page, DROPDOWN);
    await page.locator('#actions').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Home');
    await expect(item(page, 'Archive')).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    expect(await clicked(page)).toEqual([]);
    await expect(page.locator('#actions')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, 'Archive')).toBeFocused();
  });

  test('Escape closes it and gives focus back to the trigger', async ({ page }) => {
    await setUp(page, DROPDOWN);
    const trigger = page.locator('#actions');
    await trigger.focus();
    await page.keyboard.press('Space');
    await expect(item(page, 'Edit')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(item(page, 'Edit')).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('Enter on an item clicks it, closes the menu and gives focus back to the trigger', async ({ page }) => {
    await setUp(page, DROPDOWN);
    const trigger = page.locator('#actions');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    expect(await clicked(page)).toEqual(['Delete']);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
  });

  test('a click on a disabled item does nothing and keeps it open', async ({ page }) => {
    await setUp(page, DROPDOWN);
    await page.locator('#actions').click();
    await item(page, 'Archive').click({ force: true }); // Playwright won't click an aria-disabled element otherwise
    await expect(page.locator('#actions')).toHaveAttribute('aria-expanded', 'true');
  });

  test('focus leaving the menu closes it', async ({ page }) => {
    await setUp(page, DROPDOWN);
    await page.locator('#actions').focus();
    await page.keyboard.press('Enter');
    await expect(item(page, 'Edit')).toBeFocused();
    await page.locator('#after').focus();
    await expect(page.locator('#actions')).toHaveAttribute('aria-expanded', 'false');
  });

  test('a press dragged off the trigger does not swallow the next keyboard toggle', async ({ page }) => {
    await setUp(page, DROPDOWN);
    const box = (await page.locator('#actions').boundingBox())!;
    await page.mouse.move(box.x + 5, box.y + 5);
    await page.mouse.down();
    await page.mouse.move(box.x + 5, box.y + 200);
    await page.mouse.up();
    await expect(page.locator('#actions')).toHaveAttribute('aria-expanded', 'false');
    await page.locator('#actions').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#actions')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, 'Edit')).toBeFocused();
  });
});

const CONTEXT_MENU = `<div id="canvas" tabindex="0" style="position:fixed;inset:0">Right-click me</div>
  <a11y-context-menu trigger="canvas">
    <div role="menuitem">Copy</div>
    <div role="menuitem" aria-disabled="true">Cut</div>
    <div role="menuitem">Paste</div>
  </a11y-context-menu>`;

test('a mouse click on an aria-disabled dropdown item runs nothing and keeps the menu open', async ({ page }) => {
  await setUp(page, DROPDOWN);
  await page.getByRole('button', { name: 'Actions' }).click();
  // force: Playwright waits for an aria-disabled element to be enabled; a user's click lands anyway.
  await item(page, 'Archive').click({ force: true });
  expect(await clicked(page)).toEqual([]);
  await expect(item(page, 'Edit')).toBeVisible();
});

test.describe('context menu', () => {
  test('a right-click opens it at the pointer instead of the native menu, on its first item', async ({ page }) => {
    await setUp(page, CONTEXT_MENU);
    await page.evaluate(() => {
      document.addEventListener('contextmenu', (e) => ((window as unknown as { nativePrevented: boolean }).nativePrevented = e.defaultPrevented));
    });
    await page.mouse.click(200, 150, { button: 'right' });
    await expect(item(page, 'Copy')).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { nativePrevented: boolean }).nativePrevented)).toBe(true);
    const box = (await page.locator('.a11y-context-menu-wrapper').boundingBox())!;
    expect(box.y).toBeGreaterThan(150);
    expect(box.y).toBeLessThan(150 + 20);
    expect(box.x).toBeLessThanOrEqual(200);
    expect(box.x + box.width).toBeGreaterThanOrEqual(200);
  });

  test('near the bottom-right corner it stays inside the viewport', async ({ page }) => {
    await setUp(page, CONTEXT_MENU);
    await page.mouse.click(795, 595, { button: 'right' });
    const box = (await page.locator('.a11y-context-menu-wrapper').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(800);
    expect(box.y + box.height).toBeLessThanOrEqual(600);
    expect(box.y + box.height).toBeLessThanOrEqual(595); // flipped above the pointer
  });

  test('arrows reach an aria-disabled item, Enter clicks an enabled one and closes; Escape gives focus back to the trigger', async ({ page }) => {
    await setUp(page, CONTEXT_MENU);
    await page.locator('#canvas').focus();
    await page.mouse.click(200, 150, { button: 'right' });
    await expect(item(page, 'Copy')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Cut')).toBeFocused(); // aria-disabled: found, not run
    await page.keyboard.press('Enter');
    expect(await clicked(page)).toEqual([]);
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Paste')).toBeFocused();
    await page.keyboard.press('Enter');
    expect(await clicked(page)).toEqual(['Paste']);
    await expect(page.locator('.a11y-context-menu-wrapper')).toHaveCount(0);

    await page.mouse.click(300, 300, { button: 'right' });
    await expect(item(page, 'Copy')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.a11y-context-menu-wrapper')).toHaveCount(0);
    await expect(page.locator('#canvas')).toBeFocused();
  });

  test('a second right-click elsewhere moves the open menu there', async ({ page }) => {
    await setUp(page, CONTEXT_MENU);
    await page.mouse.click(100, 100, { button: 'right' });
    await expect(item(page, 'Copy')).toBeFocused();
    await page.mouse.click(500, 300, { button: 'right' });
    await expect(page.locator('.a11y-context-menu-wrapper')).toHaveCount(1);
    const box = (await page.locator('.a11y-context-menu-wrapper').boundingBox())!;
    expect(box.y).toBeGreaterThan(300);
    expect(box.x).toBeLessThanOrEqual(500);
    expect(box.x + box.width).toBeGreaterThanOrEqual(500);
  });
});

test.describe('triggers re-rendered by a framework', () => {
  /** Replaces the element with this id by a fresh copy, as a keyed re-render does. */
  const rerender = (page: Page, id: string) =>
    page.evaluate((target) => {
      const old = document.getElementById(target)!;
      old.replaceWith(old.cloneNode(true));
    }, id);

  test('a dropdown opens from its re-rendered trigger, with its ARIA', async ({ page }) => {
    await setUp(page, DROPDOWN);
    await rerender(page, 'actions');
    const trigger = page.getByRole('button', { name: 'Actions' });
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    await trigger.click();
    await expect(item(page, 'Edit')).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  test('a tooltip shows on hover of its re-rendered anchor, and still describes it', async ({ page }) => {
    await setUp(page, '<button id="info">Info</button><a11y-tooltip anchor="info">More about it</a11y-tooltip>');
    await rerender(page, 'info');
    const anchor = page.getByRole('button', { name: 'Info' });
    await expect(anchor).toHaveAccessibleDescription('More about it');
    await anchor.hover();
    await expect(page.getByRole('tooltip')).toBeVisible();
  });

  test('a context menu opens from its re-rendered trigger', async ({ page }) => {
    await setUp(page, '<div id="area" style="width:200px;height:100px">Area</div><a11y-context-menu trigger="area"><div role="menuitem">Copy</div></a11y-context-menu>');
    await rerender(page, 'area');
    await page.getByText('Area').click({ button: 'right' });
    await expect(item(page, 'Copy')).toBeFocused();
  });
});

const VIEW_MENU = `<button id="view">View</button>
  <a11y-dropdown anchor="view">
    <div role="menuitemcheckbox" id="wrap">Word wrap</div>
    <div role="menuitemcheckbox" id="ruler" aria-checked="true">Ruler</div>
    <div role="group" aria-label="Size">
      <div role="menuitemradio" id="small" aria-checked="true">Small</div>
      <div role="menuitemradio" id="large">Large</div>
    </div>
    <div role="menuitem" id="reset">Reset</div>
  </a11y-dropdown>`;

test.describe('checkbox and radio items', () => {
  test('arrows reach them; Space toggles and keeps the menu open, Enter toggles and closes', async ({ page }) => {
    await setUp(page, VIEW_MENU);
    const trigger = page.locator('#view');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const wrap = page.getByRole('menuitemcheckbox', { name: 'Word wrap' });
    await expect(wrap).toBeFocused();
    await expect(wrap).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Space');
    await expect(wrap).toHaveAttribute('aria-checked', 'true');
    await expect(wrap).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const large = page.getByRole('menuitemradio', { name: 'Large' });
    await expect(large).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(large).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#small')).toHaveAttribute('aria-checked', 'false');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
  });

  test('a click toggles a checkbox item and closes; the check mark shows only when checked', async ({ page }) => {
    await setUp(page, VIEW_MENU);
    await page.locator('#view').click();
    const mark = (id: string) => page.locator(`#${id}`).evaluate((el) => getComputedStyle(el, '::before').content);
    expect(await mark('ruler')).toMatch(/✓/);
    expect(await mark('wrap')).not.toMatch(/✓/);
    expect(await mark('small')).toMatch(/●/);
    await page.getByRole('menuitemcheckbox', { name: 'Ruler' }).click();
    await expect(page.locator('#ruler')).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('#view')).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('typeahead', () => {
  const MENU = `<button id="t">File</button>
    <a11y-dropdown anchor="t">
      <div role="menuitem">Copy</div>
      <div role="menuitem">Cut</div>
      <div role="menuitem">Paste</div>
      <div role="menuitem" aria-disabled="true">Close</div>
      <div role="menuitem">Delete</div>
    </a11y-dropdown>`;

  test('a letter moves to the next item starting with it; repeating cycles; quick letters match a prefix', async ({ page }) => {
    await setUp(page, MENU);
    await page.locator('#t').focus();
    await page.keyboard.press('Enter');
    await expect(item(page, 'Copy')).toBeFocused();
    await page.keyboard.press('d');
    await expect(item(page, 'Delete')).toBeFocused();
    await page.waitForTimeout(600);
    await page.keyboard.press('c');
    await expect(item(page, 'Copy')).toBeFocused();
    await page.keyboard.press('c');
    await expect(item(page, 'Cut')).toBeFocused(); // Close is disabled
    await page.waitForTimeout(600);
    await page.keyboard.type('pa');
    await expect(item(page, 'Paste')).toBeFocused();
    await expect(page.locator('#t')).toHaveAttribute('aria-expanded', 'true');
  });
});

test.describe('arrow keys on the dropdown trigger', () => {
  test('ArrowDown opens on the first available item, ArrowUp on the last, without scrolling the page', async ({ page }) => {
    await setUp(page, `<div style="height: 3000px"></div>${DROPDOWN}`);
    const trigger = page.locator('#actions');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    const scrollBefore = await page.evaluate(() => scrollY);
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Edit')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(item(page, 'Delete')).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
  });
});

test.describe('dropdown', () => {
  test('the trigger opens and closes it with real clicks', async ({ page }) => {
    await loadPage(
      page,
      `<button id="actions">Actions</button>
      <a11y-dropdown anchor="actions"><div role="menuitem">Edit</div><div role="menuitem">Delete</div></a11y-dropdown>`,
    );
    const trigger = page.locator('#actions');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();

    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('modal opened from a menu item', () => {
  test("focus comes back to the dropdown's trigger, not the hidden item", async ({ page }) => {
    await loadPage(
      page,
      `<button id="actions">Actions</button>
      <a11y-dropdown anchor="actions"><button role="menuitem" id="settings">Settings…</button></a11y-dropdown>
      <a11y-modal id="m"><h2>Settings</h2><button>OK</button></a11y-modal>`,
    );
    await page.evaluate(() => {
      document.getElementById('settings')!.addEventListener('click', () => ((document.getElementById('m') as HTMLElement & { open: boolean }).open = true));
    });
    await page.locator('#actions').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Settings…' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await expect(page.locator('#actions')).toBeFocused();
  });
});
