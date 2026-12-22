import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { focusInside } from './support.js';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-drawer') && !!customElements.get('a11y-emergency-dialog'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

/** Focuses the opener (an input: WebKit's Tab skips buttons), then opens `#id`. */
async function openFrom(page: Page, id: string): Promise<void> {
  await page.getByLabel('Opener').focus();
  await page.evaluate((overlayId) => (document.getElementById(overlayId) as HTMLElement & { show(): void }).show(), id);
}

const isOpen = (page: Page, id: string) =>
  page.evaluate((overlayId) => (document.getElementById(overlayId) as HTMLElement & { open: boolean }).open, id);

/** Whether focus is inside the open dialog. */
const focusInDialog = (page: Page) =>
  page.evaluate(() => !!document.activeElement?.closest('[role="dialog"], [role="alertdialog"]'));

/** Its first control: the close button the drawer adds before its content. */
const closeButton = (page: Page) => page.getByRole('button', { name: 'Close dialog' });

const wrapperBox = (page: Page) => page.locator('.a11y-drawer-wrapper').boundingBox();

test.describe('drawer', () => {
  const DRAWER = `
    <input aria-label="Opener">
    <a11y-drawer id="d" edge="left">
      <h2>Filters</h2>
      <input aria-label="Min price">
      <input aria-label="Max price">
    </a11y-drawer>`;

  test('focus moves in once it slides open, Tab stays inside, Escape closes and returns focus', async ({ page }) => {
    await setUp(page, DRAWER);
    await openFrom(page, 'd');
    await expect(closeButton(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Min price')).toBeFocused();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(await focusInDialog(page)).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await expect(page.getByLabel('Opener')).toBeFocused();
  });

  test('it slides in at its edge, and moves when the edge changes while open', async ({ page }) => {
    await setUp(page, DRAWER);
    await openFrom(page, 'd');
    await expect(closeButton(page)).toBeFocused();
    const { width } = page.viewportSize()!;
    await expect.poll(async () => Math.round((await wrapperBox(page))!.x)).toBe(0);

    await page.evaluate(() => document.getElementById('d')!.setAttribute('edge', 'right'));
    await expect
      .poll(async () => {
        const box = (await wrapperBox(page))!;
        return Math.round(box.x + box.width);
      })
      .toBe(width);
    expect(await isOpen(page, 'd')).toBe(true);
  });

  test('non-dismissible: a click on the backdrop keeps it open and focuses it', async ({ page }) => {
    await setUp(page, DRAWER.replace('edge="left"', 'edge="left" non-dismissible'));
    await openFrom(page, 'd');
    await expect(page.getByLabel('Min price')).toBeFocused(); // no close button
    const { width, height } = page.viewportSize()!;
    await page.mouse.click(width - 10, height / 2);
    await page.waitForTimeout(300);
    expect(await isOpen(page, 'd')).toBe(true);
    await expect(page.getByRole('dialog')).toBeFocused();
  });

  test('a click on the backdrop closes it', async ({ page }) => {
    await setUp(page, DRAWER);
    await openFrom(page, 'd');
    await expect(closeButton(page)).toBeFocused();
    const { width, height } = page.viewportSize()!;
    await page.mouse.click(width - 10, height / 2); // right of a left drawer
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
  });
});

test.describe('emergency dialog', () => {
  const DIALOG = `
    <input aria-label="Opener">
    <a11y-emergency-dialog id="e">
      <h2>Session expired</h2>
      <input aria-label="Code">
    </a11y-emergency-dialog>`;

  test('Escape and a backdrop click leave it open; close() closes it and returns focus', async ({ page }) => {
    await setUp(page, DIALOG);
    await openFrom(page, 'e');
    await expect(page.getByLabel('Code')).toBeFocused();

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await isOpen(page, 'e')).toBe(true);
    await expect(page.getByLabel('Code')).toBeFocused();

    await page.mouse.click(5, 5); // the backdrop: focus goes to the dialog, as on a native <dialog>, not <body>
    await page.waitForTimeout(300);
    expect(await isOpen(page, 'e')).toBe(true);
    await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Code')).toBeFocused();

    await page.evaluate(() => (document.getElementById('e') as HTMLElement & { close(): void }).close());
    await expect.poll(() => isOpen(page, 'e')).toBe(false);
    await expect(page.getByLabel('Opener')).toBeFocused();
  });
});

test('fallback-focus takes focus on close when the dialog removed its opener', async ({ page }) => {
  await setUp(
    page,
    `<h2 id="items" tabindex="-1">Items</h2>
     <ul><li><input aria-label="Opener"></li></ul>
     <a11y-modal id="m" fallback-focus="items"><h2>Delete this item?</h2><input aria-label="Reason"></a11y-modal>`,
  );
  await openFrom(page, 'm');
  await expect(page.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  await page.evaluate(() => {
    document.querySelector('li')!.remove(); // the item, opener included, is deleted from the dialog
    (document.getElementById('m') as HTMLElement & { close(): void }).close();
  });
  await expect(page.locator('#items')).toBeFocused();
});

test.describe('focus trap and disabled controls', () => {
  // A disabled control can't take focus, even with a tabindex: the trap, which moves focus on
  // every Tab itself, must skip it, or Tab stays put and everything after it is unreachable.
  const MODAL = (blocker: string) => `
    <input aria-label="Opener">
    <a11y-modal id="m">
      <h2>Settings</h2>
      <input aria-label="First">
      ${blocker}
      <input aria-label="Second">
    </a11y-modal>`;

  for (const [name, blocker] of [
    ['a disabled button with tabindex="0"', '<button disabled tabindex="0">Save</button>'],
    ['a tabindex control inside <fieldset disabled>', '<fieldset disabled><button tabindex="0">Apply</button><input tabindex="0" aria-label="Note"></fieldset>'],
  ]) {
    test(`Tab and Shift+Tab step over ${name}`, async ({ page }) => {
      await setUp(page, MODAL(blocker));
      await openFrom(page, 'm');
      await expect.poll(() => focusInDialog(page)).toBe(true);
      await page.getByLabel('First').focus();
      await page.keyboard.press('Tab');
      await expect(page.getByLabel('Second')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(page.getByLabel('First')).toBeFocused();
    });
  }
});

test.describe('alert dialogs', () => {
  /** Role and description of the open dialog wrapper, from Chromium's accessibility tree. */
  async function axDialog(page: Page, selector: string): Promise<{ role?: string; name?: string; description?: string }> {
    await page.locator(selector).evaluate((el) => {
      (window as unknown as { probe: Element }).probe = el;
    });
    const cdp = await page.context().newCDPSession(page);
    const { result } = await cdp.send('Runtime.evaluate', { expression: 'window.probe' });
    const { node } = await cdp.send('DOM.describeNode', { objectId: result.objectId });
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { backendNodeId: node.backendNodeId, fetchRelatives: false });
    const ax = nodes[0]!;
    return { role: ax.role?.value, name: ax.name?.value, description: ax.description?.value };
  }

  test('the emergency dialog is an alertdialog that reads its message', async ({ page, browserName }) => {
    await setUp(page, `
      <input aria-label="Opener">
      <a11y-emergency-dialog id="e" dialog-description="expiry">
        <h2>Session expiring</h2>
        <p id="expiry">You will be signed out in 2 minutes.</p>
        <button type="button">Stay signed in</button>
      </a11y-emergency-dialog>`);
    await openFrom(page, 'e');
    const dialog = page.getByRole('alertdialog', { name: 'Session expiring' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription('You will be signed out in 2 minutes.');
    expect((await new AxeBuilder({ page }).include('.a11y-emergency-dialog-wrapper').analyze()).violations).toEqual([]);
    if (browserName === 'chromium') {
      expect(await axDialog(page, '.a11y-emergency-dialog-wrapper')).toEqual({
        role: 'alertdialog',
        name: 'Session expiring',
        description: 'You will be signed out in 2 minutes.',
      });
    }
  });

  test('confirmDialog() is an alertdialog described by its message', async ({ page, browserName }) => {
    await setUp(page, '<input aria-label="Opener">');
    await page.getByLabel('Opener').focus();
    await page.evaluate(async () => {
      const lib = (await import('/dist/browser/all.js' as string)) as { confirmDialog(o: { title: string; message: string }): Promise<boolean> };
      void lib.confirmDialog({ title: 'Delete all notes?', message: 'This can’t be undone.' });
    });
    const dialog = page.getByRole('alertdialog', { name: 'Delete all notes?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription('This can’t be undone.');
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    expect((await new AxeBuilder({ page }).include('.a11y-modal-wrapper').analyze()).violations).toEqual([]);
    if (browserName === 'chromium') {
      expect(await axDialog(page, '.a11y-modal-wrapper')).toEqual({
        role: 'alertdialog',
        name: 'Delete all notes?',
        description: 'This can’t be undone.',
      });
    }
  });
});

test.describe('modal', () => {
  const html = `
    <main><button id="open">Open settings</button></main>
    <a11y-modal id="m"><h2>Settings</h2><input aria-label="Name"><button>Save</button></a11y-modal>`;

  test('traps Tab, inerts the page, and gives focus back on Escape', async ({ page }) => {
    await setUp(page, html);
    await page.evaluate(() => {
      document.getElementById('open')!.addEventListener('click', () => ((document.getElementById('m') as HTMLElement & { open: boolean }).open = true));
    });
    await page.locator('#open').click();

    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog).toBeVisible();
    await expect(page.locator('main')).toHaveAttribute('inert', '');
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(await focusInside(page, '.a11y-modal-wrapper')).toBe(true);
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('main')).not.toHaveAttribute('inert', '');
    // WebKit doesn't focus a clicked button: the trap remembers the pressed one instead.
    await expect(page.locator('#open')).toBeFocused();
  });

  test('Escape on a tooltip inside it closes only the tooltip', async ({ page }) => {
    await setUp(
      page,
      `<a11y-modal id="m" open><h2>Settings</h2><button id="save">Save</button>
        <a11y-tooltip anchor="save" show-delay="0">Saves your changes</a11y-tooltip></a11y-modal>`,
    );
    await page.locator('#save').focus();
    await expect(page.getByRole('tooltip')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  });

  test('a tooltip inside it is shown above it, not behind its backdrop', async ({ page }) => {
    await setUp(
      page,
      `<a11y-modal id="m" open><h2>Settings</h2><button id="save">Save</button>
        <a11y-tooltip anchor="save" show-delay="0">Saves your changes</a11y-tooltip></a11y-modal>`,
    );
    await page.locator('#save').focus();
    await expect(page.getByRole('tooltip')).toBeVisible();
    const { onTop, zIndex } = await page.evaluate(() => {
      const wrapper = document.querySelector('.a11y-tooltip-wrapper')!;
      const r = wrapper.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { onTop: !!hit && wrapper.contains(hit), zIndex: getComputedStyle(wrapper).zIndex };
    });
    expect(onTop).toBe(true);
    expect(zIndex).toBe('513');
  });

  test('a snackbar shown while it is open is above its backdrop', async ({ page }) => {
    await setUp(page, '<a11y-snackbar id="s"></a11y-snackbar><a11y-modal id="m" open><h2>Settings</h2><button>Save</button></a11y-modal>');
    await page.evaluate(() => (document.getElementById('s') as HTMLElement & { notify(m: string): void }).notify('Saved'));
    const toast = page.locator('.a11y-snackbar');
    await expect(toast).toBeVisible();
    const { onTop, zIndex } = await page.evaluate(() => {
      const el = document.querySelector('.a11y-snackbar')!;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { onTop: !!hit && el.contains(hit), zIndex: getComputedStyle(document.getElementById('s')!).zIndex };
    });
    expect(onTop).toBe(true);
    expect(zIndex).toBe('515');
  });

  test('Tab reaches controls inside a web component', async ({ page }) => {
    await setUp(page, '<a11y-modal id="m"><h2>Settings</h2><x-field></x-field><button id="after">After</button></a11y-modal>');
    await page.evaluate(() => {
      customElements.define(
        'x-field',
        class extends HTMLElement {
          connectedCallback(): void {
            if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = '<input aria-label="Inner">';
          }
        },
      );
      (document.getElementById('m') as HTMLElement & { open: boolean }).open = true;
    });
    // × close button first, then the web component's input, then "After".
    await expect(page.locator('.a11y-modal-close-button')).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.querySelector('x-field')!.shadowRoot!.activeElement?.getAttribute('aria-label'))).toBe('Inner');
    await page.keyboard.press('Tab');
    await expect(page.locator('#after')).toBeFocused();
  });
});

test.describe('stacked modal layers', () => {
  type Openable = HTMLElement & { open: boolean };
  const open = (page: Page, id: string, value = true) =>
    page.evaluate(([el, v]) => ((document.getElementById(el as string) as Openable).open = v as boolean), [id, value] as const);

  const html = `
    <main><button id="trigger">Open A</button></main>
    <a11y-modal id="a"><h2>A</h2><button id="open-b">Open B</button>
      <button id="more">More</button>
      <a11y-dropdown anchor="more"><button role="menuitem">Edit</button><button role="menuitem">Delete</button></a11y-dropdown>
    </a11y-modal>
    <a11y-modal id="b"><h2>B</h2><button id="in-b">In B</button></a11y-modal>
    <a11y-blocking-loader id="loader"></a11y-blocking-loader>`;

  test('a modal declared in the page and opened from another one is usable', async ({ page }) => {
    await setUp(page, html);
    await page.locator('#trigger').focus();
    await open(page, 'a');
    await expect(page.getByRole('dialog', { name: 'A' })).toBeVisible();
    await open(page, 'b');
    await expect(page.getByRole('dialog', { name: 'B' })).toBeVisible();
    expect(await page.evaluate(() => !!document.getElementById('in-b')!.closest('[inert]'))).toBe(false);
    await expect.poll(() => focusInside(page, '#b')).toBe(true); // once B is shown (the dialog itself until then)
    // Inert content can't take focus (WebKit doesn't focus clicked buttons, so focus it directly).
    expect(await page.evaluate(() => (document.getElementById('in-b')!.focus(), document.activeElement?.id))).toBe('in-b');
  });

  test('a dropdown inside a modal can be used from the keyboard', async ({ page }) => {
    await setUp(page, html);
    await open(page, 'a');
    await page.locator('#more').click();
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
  });

  test('closing the lower modal first keeps the page inert and focus in the top one', async ({ page }) => {
    await setUp(page, html);
    await page.locator('#trigger').focus();
    await open(page, 'a');
    await open(page, 'b');
    await open(page, 'a', false);
    await expect(page.getByRole('dialog', { name: 'A' })).toBeHidden();
    await expect(page.locator('main')).toHaveAttribute('inert', '');
    await expect.poll(() => focusInside(page, '#b')).toBe(true); // once B is shown (the dialog itself until then)

    await open(page, 'b', false);
    await expect(page.locator('main')).not.toHaveAttribute('inert', '');
    await expect(page.locator('#trigger')).toBeFocused();
  });

  test('a blocking loader over a modal keeps blocking after the modal closes', async ({ page }) => {
    await setUp(page, html);
    await open(page, 'a');
    await open(page, 'loader');
    await expect(page.locator('#loader')).toBeFocused();
    await open(page, 'a', false);
    await expect(page.getByRole('dialog', { name: 'A' })).toBeHidden();
    await expect(page.locator('main')).toHaveAttribute('inert', '');
    await expect(page.locator('#loader')).toBeFocused();
    await open(page, 'loader', false);
    await expect(page.locator('main')).not.toHaveAttribute('inert', '');
  });
});

test.describe('modal focus', () => {
  test('focus is on the dialog until it is shown, then on its first control', async ({ page }) => {
    await setUp(page, '<main><button id="trigger">Open</button></main><a11y-modal id="m"><h2>Title</h2><button id="ok">OK</button></a11y-modal>');
    await page.locator('#trigger').focus();
    const atOpen = await page.evaluate(() => {
      (document.getElementById('m') as HTMLElement & { open: boolean }).open = true;
      return document.activeElement?.getAttribute('role');
    });
    expect(atOpen).toBe('dialog');
    await expect(page.locator('.a11y-modal-close-button')).toBeFocused();
  });
});
