import { expect, test, type Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-modal'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

/** Whether focus is inside `selector`, looking through shadow roots. */
function focusInside(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((sel) => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    const root = document.querySelector(sel);
    return !!active && !!root && (root.contains(active) || root.contains((active.getRootNode() as ShadowRoot).host ?? null));
  }, selector);
}

test.describe('checkbox-group', () => {
  test('select-all with every option disabled keeps the page responsive', async ({ page }) => {
    await setUp(
      page,
      `<a11y-checkbox-group legend="Toppings" select-all disabled>
        <label><input type="checkbox" value="a"> A</label>
        <label><input type="checkbox" value="b"> B</label>
      </a11y-checkbox-group>`,
    );
    // Any mutation re-syncs; before the fix this started an endless MutationObserver loop.
    await page.evaluate(() => document.querySelector('a11y-checkbox-group label')!.append(' more'));
    await expect(page.locator('.a11y-checkbox-group__select-all-input')).toBeDisabled();
    expect(await page.evaluate(() => 'still responsive')).toBe('still responsive');
  });
});

test.describe('dropdown', () => {
  test('the trigger opens and closes it with real clicks', async ({ page }) => {
    await setUp(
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

test.describe('tabs', () => {
  test('arrow keys move the selection and show its panel', async ({ page }) => {
    await setUp(
      page,
      `<a11y-tabs label="Projects">
        <div data-tablist><button data-tab="tools">Tools</button><button data-tab="apps">Apps</button></div>
        <section data-panel="tools">Tools panel</section>
        <section data-panel="apps">Apps panel</section>
      </a11y-tabs>`,
    );
    await page.getByRole('tab', { name: 'Tools' }).click();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Apps' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Apps' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Apps panel')).toBeVisible();
    await expect(page.getByText('Tools panel')).toBeHidden();
  });
});

test.describe('file-input', () => {
  test('a dropped file is listed, announced and submitted with the input', async ({ page }) => {
    await setUp(
      page,
      `<a11y-file-input>
        <a11y-label>Attachments</a11y-label>
        <input type="file" name="attachments" multiple>
      </a11y-file-input>`,
    );
    await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
      const zone = document.querySelector('.a11y-file-input__dropzone')!;
      for (const type of ['dragenter', 'dragover', 'drop']) {
        zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }));
      }
    });
    await expect(page.locator('.a11y-file-input__name')).toHaveText('notes.txt');
    await expect(page.getByRole('status')).toHaveText('notes.txt added');
    expect(await page.evaluate(() => document.querySelector<HTMLInputElement>('input[type="file"]')!.files?.[0]?.name)).toBe('notes.txt');
  });
});

test.describe('raw() sanitizer', () => {
  // Form named properties shadow built-ins (`form.children`, `form.attributes`, …) in real
  // browsers only — jsdom doesn't implement them, so this has to run here.
  const payloads = [
    '<form><img name="children" src="x" onerror="window.__xss = 1"></form>',
    '<form onclick="window.__xss = 2"><input name="attributes"></form>',
    '<form onclick="window.__xss = 3"><input name="localName"><img src="x" onerror="window.__xss = 3"></form>',
    '<form onclick="window.__xss = 4"><input name="removeAttribute"></form>',
    '<form onclick="window.__xss = 5"><input name="content"><img src="x" onerror="window.__xss = 5"></form>',
  ];

  for (const payload of payloads) {
    test(`strips handlers despite DOM clobbering: ${payload}`, async ({ page }) => {
      await setUp(page, '');
      await page.evaluate(async (markup) => {
        const { notify } = (await import('/dist/browser/all.js')) as typeof import('../src/all.js');
        // raw() brands through Symbol.for, so the core module's raw() works with the bundle's notify().
        const { raw } = (await import('/dist/core/template.js')) as typeof import('../src/core/template.js');
        notify(raw(markup), { duration: 60_000 });
      }, payload);
      const toast = page.locator('.a11y-snackbar');
      await expect(toast).toHaveCount(1);
      await page.evaluate(() => document.querySelector<HTMLElement>('.a11y-snackbar form')?.click());
      await page.waitForTimeout(200); // let the broken <img> fire its error event
      expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
      expect(await toast.evaluate((el) => [...el.querySelectorAll('*')].some((n) => n.getAttributeNames().some((a) => a.startsWith('on'))))).toBe(false);
    });
  }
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

test.describe('modal opened from a menu item', () => {
  test("focus comes back to the dropdown's trigger, not the hidden item", async ({ page }) => {
    await setUp(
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

test.describe('DOM clobbering', () => {
  // `document` and `<form>` are [LegacyOverrideBuiltIns]: a named element shadows their built-ins in
  // real browsers only (jsdom doesn't implement it). Markup injected directly, not through raw(), tests
  // that the library reads through the prototypes; the raw() tests check the sanitizer drops the names.
  type Openable = HTMLElement & { open: boolean };
  const DOCUMENT_CLOBBERS = `
    <img name="createElement"><img name="getElementById"><form name="querySelector"></form>
    <form name="body"></form><img name="activeElement"><img name="addEventListener">`;

  test('raw() drops ids and names that would shadow document or form built-ins', async ({ page }) => {
    await setUp(page, '<form name="login"></form>');
    const names = await page.evaluate(async () => {
      const { notify } = (await import('/dist/browser/all.js')) as typeof import('../src/all.js');
      const { raw } = (await import('/dist/core/template.js')) as typeof import('../src/core/template.js');
      notify(raw('<img name="createElement"><form id="body"><input name="action"><input name="email"></form><form name="login"></form>'), { duration: 60_000 });
      const message = document.querySelector('.a11y-snackbar__message')!;
      return [typeof document.createElement, ...[...message.querySelectorAll('*')].map((el) => `${el.localName}:${el.getAttribute('id') ?? ''}:${el.getAttribute('name') ?? ''}`)];
    });
    expect(names).toEqual(['function', 'img::', 'form::', 'input::', 'input::email', 'form::']);
  });

  // Playwright's own engines (locator actionability, getByRole) read these properties off the
  // instance too, so with clobbering markup on the page the checks below go through `evaluate()`,
  // the prototypes and mouse coordinates instead.
  const q = (page: Page, selector: string) =>
    page.evaluate((sel) => !!Document.prototype.querySelector.call(document, sel), selector);
  const clickAt = async (page: Page, selector: string) => {
    const box = await page.evaluate((sel) => {
      const r = Document.prototype.querySelector.call(document, sel)!.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, selector);
    await page.mouse.click(box.x, box.y);
  };

  test('document built-ins shadowed by named page elements do not break rendering, overlays or focus', async ({ page }) => {
    await setUp(page, `<main><button id="open">Open</button></main>${DOCUMENT_CLOBBERS}<a11y-modal id="m"><h2>Settings</h2><button>Save</button></a11y-modal>`);
    expect(await page.evaluate(() => [typeof document.createElement, (document.body as Element).localName])).toEqual(['object', 'form']);

    const rendered = await page.evaluate(async () => {
      const { notify } = (await import('/dist/browser/all.js')) as typeof import('../src/all.js');
      const { h } = (await import('/dist/core/dom.js')) as typeof import('../src/core/dom.js');
      notify('first', { duration: 60_000 });
      notify('second', { duration: 60_000 });
      return [h('b', null, 'x').outerHTML, Document.prototype.querySelectorAll.call(document, '.a11y-snackbar').length];
    });
    expect(rendered).toEqual(['<b>x</b>', 2]);

    await page.evaluate(() => {
      const byId = (id: string) => Document.prototype.getElementById.call(document, id)!;
      byId('open').onclick = () => ((byId('m') as Openable).open = true);
    });
    await clickAt(page, '#open');
    await expect.poll(() => q(page, 'body > .a11y-modal-overlay > .a11y-modal-wrapper[role="dialog"]')).toBe(true);
    // Portaled to the real <body>, not the <form name="body">, and the page behind it is inert.
    expect(await q(page, 'form[name="body"] .a11y-modal-overlay')).toBe(false);
    expect(await q(page, 'main[inert]')).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => q(page, 'main[inert]')).toBe(false);
    expect(await page.evaluate(() => (Object.getOwnPropertyDescriptor(Document.prototype, 'activeElement')!.get!.call(document) as Element).id)).toBe('open');
  });

  test('a click on a form whose control is named parentNode, with nested overlays open, does not freeze the page', async ({ page }) => {
    await setUp(
      page,
      `<button id="p-trigger">Info</button>
      <a11y-popover id="p" anchor="p-trigger">
        <button id="d-trigger">Actions</button>
        <a11y-dropdown id="d" anchor="d-trigger"><button role="menuitem">Edit</button></a11y-dropdown>
      </a11y-popover>
      <form style="position: fixed; right: 0; bottom: 0"><div><input id="field" name="parentNode" aria-label="Field"></div></form>`,
    );
    await page.evaluate(() => ((document.getElementById('p') as Openable).open = true));
    await page.waitForTimeout(50); // outside-click listeners are bound on the next tick
    await page.evaluate(() => ((document.getElementById('d') as Openable).open = true));
    await page.waitForTimeout(50);
    await clickAt(page, '#field');
    // Answering at all means the main thread isn't stuck; the outside click closed both overlays.
    expect(await page.evaluate(() => ['p', 'd'].map((id) => (document.getElementById(id) as Openable).open))).toEqual([false, false]);
  });

  test('a modal traps Tab around a focusable form whose controls shadow matches, closest and getAttribute', async ({ page }) => {
    await setUp(
      page,
      `<a11y-modal id="m"><h2>Settings</h2><button id="first">First</button>
        <form tabindex="0" aria-label="Form"><input name="matches" aria-label="A"><input name="closest" aria-label="B"><input name="getAttribute" aria-label="C"></form>
        <button id="last">Last</button></a11y-modal>`,
    );
    await page.evaluate(() => ((document.getElementById('m') as Openable).open = true));
    await expect.poll(() => q(page, '.a11y-modal-wrapper[role="dialog"]')).toBe(true);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      expect(await focusInside(page, '.a11y-modal-wrapper')).toBe(true);
    }
  });
});

test.describe('tooltip on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: false, viewport: { width: 390, height: 700 } });

  const markup = `<button id="lang" style="margin:100px">FR</button>
    <a11y-tooltip anchor="lang">Change language</a11y-tooltip>`;

  /** Presses `#lang` with a touch pointer for `ms`, with synthetic pointer events: Playwright's tap() is instant. */
  async function touchPress(page: Page, ms: number): Promise<void> {
    await page.evaluate(async (duration) => {
      const button = document.getElementById('lang')!;
      const r = button.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, clientX: r.x + 5, clientY: r.y + 5 };
      button.dispatchEvent(new PointerEvent('pointerenter', { ...init, bubbles: false }));
      button.dispatchEvent(new PointerEvent('pointerdown', init));
      await new Promise((resolve) => setTimeout(resolve, duration));
      button.dispatchEvent(new PointerEvent('pointerup', init));
      button.dispatchEvent(new PointerEvent('pointerleave', { ...init, bubbles: false }));
    }, ms);
  }

  test('a tap does not leave the tooltip showing', async ({ page }) => {
    await setUp(page, markup);
    await page.locator('#lang').tap();
    await page.waitForTimeout(600); // past show-delay (300) and the long press (500)
    await expect(page.getByRole('tooltip')).toBeHidden();
  });

  test('a long press shows it, and a tap elsewhere hides it', async ({ page }) => {
    await setUp(page, markup);
    await touchPress(page, 600);
    await expect(page.getByRole('tooltip')).toBeVisible();
    await page.touchscreen.tap(10, 650);
    await expect(page.getByRole('tooltip')).toBeHidden();
  });
});

test.describe('tooltip with a mouse and keyboard', () => {
  // tabindex="0": WebKit's default Tab order skips buttons without one.
  const markup = `<button id="before" tabindex="0">Before</button><button id="save" tabindex="0" style="margin:100px">Save</button>
    <a11y-tooltip anchor="save">Saves your changes</a11y-tooltip>`;

  test('hover shows it; a click hides it until the pointer leaves and comes back', async ({ page }) => {
    await setUp(page, markup);
    await page.locator('#save').hover();
    await expect(page.getByRole('tooltip')).toBeVisible();
    await page.locator('#save').click();
    await expect(page.getByRole('tooltip')).toBeHidden();
    await page.waitForTimeout(500);
    await expect(page.getByRole('tooltip')).toBeHidden();
    await page.mouse.move(0, 0);
    await page.locator('#save').hover();
    await expect(page.getByRole('tooltip')).toBeVisible();
  });

  test('Tab focus shows it', async ({ page }) => {
    await setUp(page, markup);
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#save')).toBeFocused();
    await expect(page.getByRole('tooltip')).toBeVisible();
  });
});

test.describe('tooltip when focus returns from a modal', () => {
  // tabindex="0": WebKit's default Tab order skips buttons without one.
  const markup = `<button id="before" tabindex="0">Before</button>
    <button id="open" tabindex="0" style="margin:80px">Open</button>
    <a11y-tooltip anchor="open" show-delay="0">Opens settings</a11y-tooltip>
    <a11y-modal id="m"><h2>Settings</h2><button id="inside" tabindex="0">Inside</button><button id="close" tabindex="0">Close</button></a11y-modal>`;

  async function setUpModal(page: Page): Promise<void> {
    await setUp(page, markup);
    await page.evaluate(() => {
      const modal = document.getElementById('m') as HTMLElement & { open: boolean };
      document.getElementById('open')!.addEventListener('click', () => (modal.open = true));
      document.getElementById('close')!.addEventListener('click', () => (modal.open = false));
    });
  }

  async function openWithKeyboard(page: Page): Promise<void> {
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  }

  test('shows it after Escape', async ({ page }) => {
    await setUpModal(page);
    await openWithKeyboard(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#open')).toBeFocused();
    await expect(page.getByRole('tooltip')).toBeVisible();
  });

  test('shows it after the close button is pressed with the keyboard', async ({ page }) => {
    await setUpModal(page);
    await openWithKeyboard(page);
    await page.locator('#close').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#open')).toBeFocused();
    await expect(page.getByRole('tooltip')).toBeVisible();
  });

  test('shows it after Escape, even when the modal was opened with the mouse (Firefox has no focus ring then)', async ({ page }) => {
    await setUpModal(page);
    await page.locator('#open').click();
    await page.mouse.move(0, 0);
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#open')).toBeFocused();
    await expect(page.getByRole('tooltip')).toBeVisible();
  });

  test('keeps it hidden after the close button is clicked', async ({ page }) => {
    await setUpModal(page);
    await page.locator('#open').click();
    await page.locator('#close').click();
    await page.mouse.move(0, 0);
    await expect(page.locator('#open')).toBeFocused();
    await page.waitForTimeout(300);
    await expect(page.getByRole('tooltip')).toBeHidden();
  });
});

test.describe('tree', () => {
  const TREE = `<a11y-tree label="Food"><ul>
    <li data-tree-item="fruits" data-tree-expanded><span data-tree-label><span data-tree-toggle></span>Fruits</span>
      <ul data-tree-group>
        <li data-tree-item="apple"><span data-tree-label>Apple</span></li>
        <li data-tree-item="cherry"><span data-tree-label>Cherry</span></li>
      </ul></li>
    <li data-tree-item="grains" data-tree-parent><span data-tree-label><span data-tree-toggle></span>Grains</span></li>
  </ul></a11y-tree>`;

  /** The focused item's key, looking through shadow roots. */
  const focusedKey = (page: Page) =>
    page.evaluate(() => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active?.getAttribute('data-tree-item') ?? null;
    });

  test('one Tab stop, arrows, typeahead and a lazy parent with real keys', async ({ page }) => {
    // Text inputs: Safari's Tab skips buttons by default.
    await setUp(page, `<input id="before" aria-label="Before">${TREE}<input id="after" aria-label="After">`);
    await page.evaluate(() => {
      document.querySelector('a11y-tree')!.onToggle = (item, expanded) => {
        if (expanded && !item.querySelector('[data-tree-group]')) {
          item.insertAdjacentHTML('beforeend', '<ul data-tree-group><li data-tree-item="rice"><span data-tree-label>Rice</span></li></ul>');
        }
      };
    });
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    expect(await focusedKey(page)).toBe('fruits');
    await page.keyboard.press('ArrowDown');
    expect(await focusedKey(page)).toBe('apple');
    await page.keyboard.press('c');
    expect(await focusedKey(page)).toBe('cherry');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-tree-item="grains"]')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowRight');
    expect(await focusedKey(page)).toBe('rice');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
    await page.keyboard.press('Shift+Tab');
    expect(await focusedKey(page)).toBe('rice');
  });

  test('a click on the toggle closes the parent and keeps focus on the item', async ({ page }) => {
    await setUp(page, TREE);
    await page.locator('[data-tree-item="fruits"] > [data-tree-label] > [data-tree-toggle]').click();
    await expect(page.locator('[data-tree-item="fruits"]')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-tree-item="apple"]')).toBeHidden();
    expect(await focusedKey(page)).toBe('fruits');
  });

  test('Right and Left swap in right-to-left text', async ({ page }) => {
    await setUp(page, `<div dir="rtl">${TREE}</div>`);
    await page.locator('[data-tree-item="fruits"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-tree-item="fruits"]')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-tree-item="fruits"]')).toHaveAttribute('aria-expanded', 'true');
  });

  test('works inside an open shadow root: Tab, arrows, typeahead, removal', async ({ page }) => {
    await setUp(page, '<input id="before" aria-label="Before"><div id="host"></div>');
    await page.evaluate((markup) => {
      document.querySelector('#host')!.attachShadow({ mode: 'open' }).innerHTML = markup;
    }, TREE);
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    expect(await focusedKey(page)).toBe('fruits');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('c');
    expect(await focusedKey(page)).toBe('cherry');
    await page.evaluate(() => document.querySelector('#host')!.shadowRoot!.querySelector('[data-tree-item="cherry"]')!.remove());
    await expect.poll(() => focusedKey(page)).toBe('fruits');
  });

  test('selection="multiple": clicks and Space toggle, Shift ranges, Ctrl/Cmd+A, with real input', async ({ page }) => {
    await setUp(page, `<p>Page text</p>${TREE.replace('<a11y-tree label="Food">', '<a11y-tree label="Food" selection="multiple">')}`);
    const selected = () => page.locator('a11y-tree').evaluate((el) => (el as HTMLElement & { selectedKeys: string[] }).selectedKeys);
    await expect(page.locator('a11y-tree > ul')).toHaveAttribute('aria-multiselectable', 'true');

    await page.getByText('Apple').click();
    expect(await selected()).toEqual(['apple']);
    await page.keyboard.press('Space');
    expect(await selected()).toEqual([]);
    await page.keyboard.press('Space'); // the anchor
    await page.keyboard.press('Shift+ArrowDown');
    expect(await focusedKey(page)).toBe('cherry');
    expect(await selected()).toEqual(['apple', 'cherry']);
    await page.keyboard.press('ArrowUp'); // focus only
    expect(await selected()).toEqual(['apple', 'cherry']);

    await page.getByText('Apple').click(); // off: the anchor is apple
    await page.getByText('Grains').click({ modifiers: ['Shift'] });
    expect(await selected()).toEqual(['apple', 'cherry', 'grains']);

    await page.keyboard.press('ControlOrMeta+a');
    expect(await selected()).toEqual(['fruits', 'apple', 'cherry', 'grains']);
    expect(await page.evaluate(() => String(getSelection()))).toBe(''); // not the page's select-all
    await expect(page.locator('.a11y-live-announcer[role="status"]')).toHaveText(/4 selected\s*$/); // ends with the new count (the range's, sent within 100 ms, is joined before it)
  });
});

test.describe('announce', () => {
  test('still announces while a modal is open: its region is never inert', async ({ page }) => {
    await setUp(page, '<main><p>Page</p></main><a11y-modal open><h2>Dialog</h2><button>OK</button></a11y-modal>');
    await expect(page.locator('main')).toHaveAttribute('inert', '');
    await page.evaluate(async () => {
      const m = await import('/dist/browser/all.js' as string);
      m.announce('Saved');
      m.announce('Saved again');
    });
    const region = page.locator('.a11y-live-announcer[role="status"]');
    await expect(region).toHaveText('Saved. Saved again');
    expect(await region.evaluate((el) => el.closest('[inert]') === null && el.getBoundingClientRect().width <= 1)).toBe(true);
  });

  test('<a11y-live-region> announce() makes a repeat differ, without emptying it first', async ({ page }) => {
    await setUp(page, '<a11y-live-region>4 matches</a11y-live-region>');
    const region = page.locator('a11y-live-region');
    await expect(region).toHaveAttribute('role', 'status');
    const sequence = await region.evaluate(async (el: HTMLElement & { announce(t: string): void }) => {
      el.announce('4 matches');
      const first = el.textContent;
      await new Promise((r) => setTimeout(r, 150));
      return [first, el.textContent];
    });
    expect(sequence).toEqual(['4 matches', '4 matches\u00A0']); // no flicker; a trailing non-breaking space so VoiceOver reads it again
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

test('the manual screen-reader page runs its scenarios', async ({ page }) => {
  await page.goto('/e2e/screen-readers.html');
  await page.waitForFunction(() => !!customElements.get('a11y-modal'));
  await page.getByRole('button', { name: 'Polite announcement' }).click();
  await expect(page.locator('.a11y-live-announcer[role="status"]')).toHaveText('Copied to the clipboard');
  await page.getByRole('button', { name: 'Live region on the page, same text twice' }).click();
  await expect(page.locator('#page-region')).toHaveText('4 matches');
});

test.describe('a11y-reorder', () => {
  /** A 4-item list whose listener re-renders `order` (rows replaced), logging every event. */
  async function setUpReorder(page: Page): Promise<void> {
    await setUp(page, '');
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
});
