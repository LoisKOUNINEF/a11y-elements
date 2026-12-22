import { expect, test } from '@playwright/test';
import { loadPage, focusInside } from './support.js';

/**
 * Known mutation-XSS vectors through raw(): the node path (markup parsed once and inserted as
 * nodes) and the string path (`String(raw(x))` assigned to innerHTML, which parses it again).
 * Each sets `window.__xss` if any script runs; inserted markup is also checked for handlers.
 */
const RUN = 'window.__xss=1';
const VECTORS: Record<string, string> = {
  'noscript attribute breakout': `<noscript><p title="</noscript><img src=x onerror=${RUN}>"></noscript>`,
  'mglyph/style comment': `<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=${RUN}&gt;">`,
  'svg </p> style': `<svg></p><style><a id="</style><img src=1 onerror=${RUN}>">`,
  'nested form in math': `<form><math><mtext></form><form><mglyph><style></math><img src onerror=${RUN}>`,
  'textarea in svg path id': `<math><mi><mglyph><svg><mtext><textarea><path id="</textarea><img onerror=${RUN} src=1>">`,
  'foreignobject style': `<svg><foreignobject><p><style><p title="</style><iframe onload&#x3d;${RUN}<!--"></style>`,
  'xmp attribute': `<xmp><p title="</xmp><img src=x onerror=${RUN}>">`,
  'noembed attribute': `<noembed><p title="</noembed><img src=x onerror=${RUN}>">`,
  'noframes attribute': `<noframes><p title="</noframes><img src=x onerror=${RUN}>">`,
  'select > template > style': `<select><template><style><!--</style><img src=x onerror=${RUN}></template></select>`,
  'svg title': `<svg><title><a id="</title><img src=x onerror=${RUN}>"></a></title></svg>`,
  'math mi table style': `<math><mi><table><mi><style><a title="</style><img src=x onerror=${RUN}>"></a></style></mi></table></mi></math>`,
};

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-modal'));
});

for (const [name, vector] of Object.entries(VECTORS)) {
  test(`raw() neutralizes: ${name}`, async ({ page }) => {
    const result = await page.evaluate(async (markup) => {
      const { raw } = (await import('/dist/core/template.js')) as typeof import('../src/core/template.js');
      const { h } = (await import('/dist/core/dom.js')) as typeof import('../src/core/dom.js');
      const w = window as unknown as { __xss?: number };
      const check = async (insert: (host: HTMLElement) => void): Promise<boolean> => {
        w.__xss = 0;
        const host = document.body.appendChild(document.createElement('div'));
        insert(host);
        await new Promise((resolve) => setTimeout(resolve, 150)); // let a broken <img> fire its error event
        const unsafe =
          w.__xss === 1 ||
          !!host.querySelector('script') ||
          [...host.querySelectorAll('*')].some((el) => el.getAttributeNames().some((attr) => attr.startsWith('on')));
        host.remove();
        return unsafe;
      };
      return {
        nodePath: await check((host) => host.append(h('div', null, raw(markup)))),
        stringPath: await check((host) => {
          host.innerHTML = String(raw(markup));
        }),
      };
    }, vector);
    expect(result).toEqual({ nodePath: false, stringPath: false });
  });
}

test('the check catches markup that is not sanitized', async ({ page }) => {
  const caught = await page.evaluate(async (markup) => {
    const host = document.body.appendChild(document.createElement('div'));
    host.innerHTML = markup;
    await new Promise((resolve) => setTimeout(resolve, 150));
    return (window as unknown as { __xss?: number }).__xss === 1;
  }, `<img src=x onerror=${RUN}>`);
  expect(caught).toBe(true);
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
      await loadPage(page, '');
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

test.describe('DOM clobbering', () => {
  // `document` and `<form>` are [LegacyOverrideBuiltIns]: a named element shadows their built-ins in
  // real browsers only (jsdom doesn't implement it). Markup injected directly, not through raw(), tests
  // that the library reads through the prototypes; the raw() tests check the sanitizer drops the names.
  type Openable = HTMLElement & { open: boolean };
  const DOCUMENT_CLOBBERS = `
    <img name="createElement"><img name="getElementById"><form name="querySelector"></form>
    <form name="body"></form><img name="activeElement"><img name="addEventListener">`;

  test('raw() drops ids and names that would shadow document or form built-ins', async ({ page }) => {
    await loadPage(page, '<form name="login"></form>');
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
    await loadPage(page, `<main><button id="open">Open</button></main>${DOCUMENT_CLOBBERS}<a11y-modal id="m"><h2>Settings</h2><button>Save</button></a11y-modal>`);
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
    await loadPage(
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
    await loadPage(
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
