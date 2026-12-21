import { expect, test, type Page } from '@playwright/test';

/**
 * Each per-element stylesheet (`dist/css/<element>.css`) must style its
 * element exactly as `a11y.css` does: same markup, same computed styles on
 * every node (and its ::before/::after), on the page and adopted in a shadow
 * root. This is what proves each file holds everything its element builds on.
 */

const FIXTURES: Record<string, string> = {
  anchor: `<a11y-anchor><a href="#x">Jump</a></a11y-anchor><p id="x">X</p>`,
  avatar: `<a11y-avatar alt="Jane Doe" initials="JD" size="3rem"></a11y-avatar><a11y-avatar alt="John Roe" initials="JR" shape="square"></a11y-avatar>`,
  button: `<a11y-button disabled-reason="Not yet."><button type="button">Copy</button></a11y-button><a11y-button busy><button type="button">Pay</button></a11y-button>`,
  'card-link': `<a11y-card-link describe><div class="card"><h3><a href="#a">Why?</a></h3><p data-card-description>Because.</p></div></a11y-card-link>`,
  checkbox: `<a11y-checkbox label="Accept terms"><input type="checkbox" required></a11y-checkbox>`,
  'checkbox-group': `<a11y-checkbox-group legend="Toppings" select-all>
      <label><input type="checkbox" value="cheese"> Cheese</label><label><input type="checkbox" value="ham" disabled> Ham</label>
    </a11y-checkbox-group>`,
  'file-input': `<a11y-file-input previews><a11y-label>Files</a11y-label><input type="file" multiple required>
      <a11y-hint>PDF only.</a11y-hint><a11y-error>Add a file</a11y-error></a11y-file-input>`,
  input: `<a11y-input><a11y-label>Email</a11y-label><input type="email" required><a11y-hint>Never shared.</a11y-hint><a11y-error>Bad</a11y-error></a11y-input>`,
  label: `<a11y-label for="s">Search</a11y-label><input id="s" type="search">`,
  picture: `<a11y-picture><picture><img alt="A sunset" width="20" height="10"></picture><figcaption>Sunset</figcaption></a11y-picture>`,
  progress: `<a11y-progress value="50" max="100" label="Uploading"></a11y-progress><a11y-progress label="Waiting"></a11y-progress>`,
  'radio-group': `<a11y-radio-group legend="Plan"><label><input type="radio" name="p" value="a" checked> A</label><label><input type="radio" name="p" value="b"> B</label></a11y-radio-group>`,
  select: `<a11y-select label="Country"><select><option>US</option><option>CA</option></select></a11y-select>`,
  skeleton: `<a11y-skeleton variant="text" lines="3"></a11y-skeleton><a11y-skeleton variant="circle" width="3rem"></a11y-skeleton><a11y-skeleton height="4rem"></a11y-skeleton>`,
  spinner: `<a11y-spinner label="Saving"></a11y-spinner>`,
  switch: `<a11y-switch label="Notifications"><input type="checkbox" checked></a11y-switch>`,
  tabs: `<a11y-tabs label="Projects" selected="b"><div data-tablist><button data-tab="a">A</button><button data-tab="b">B</button><button data-tab="c" disabled>C</button></div>
      <section data-panel="a">a</section><section data-panel="b">b</section><section data-panel="c">c</section></a11y-tabs>`,
  toolbar: `<a11y-toolbar aria-label="Formatting"><button>B</button><button>I</button></a11y-toolbar><a11y-toolbar aria-label="Side" orientation="vertical"><button>A</button><button>B</button></a11y-toolbar>`,
  textarea: `<a11y-textarea><a11y-label>Bio</a11y-label><textarea required maxlength="20"></textarea><a11y-counter></a11y-counter><a11y-error>Bad</a11y-error></a11y-textarea>`,
  tree: `<a11y-tree label="Food" selection="single" selected="b"><ul>
      <li data-tree-item="a" data-tree-expanded><span data-tree-label><span data-tree-toggle></span>Fruits</span>
        <ul data-tree-group><li data-tree-item="b"><span data-tree-label><span data-tree-toggle></span>Apple</span></li></ul></li>
      <li data-tree-item="c" data-tree-parent><span data-tree-label><span data-tree-toggle></span>Grains</span></li></ul></a11y-tree>`,
  reorder: `<a11y-reorder label="List"><ul><li data-reorder-item="a"><button data-reorder-handle aria-pressed="true">⋮</button>A
      <button data-reorder-move="up">↑</button></li><li data-reorder-item="b"><button data-reorder-handle>⋮</button>B</li></ul></a11y-reorder>`,
  'visually-hidden': `<button>X <a11y-visually-hidden>Delete</a11y-visually-hidden></button>`,
  'live-region': `<a11y-live-region>Ready</a11y-live-region><a11y-live-region politeness="assertive" visually-hidden>Hidden</a11y-live-region>`,
  'blocking-loader': `<a11y-blocking-loader message="Saving" open></a11y-blocking-loader>`,
  'context-menu': `<div id="canvas">Canvas</div><a11y-context-menu trigger="canvas" open><div role="menuitem">Copy</div><div role="menuitem" aria-disabled="true">Paste</div></a11y-context-menu>`,
  drawer: `<a11y-drawer edge="left" open><h2>Filters</h2><p>…</p></a11y-drawer>`,
  dropdown: `<button id="b">Actions</button><a11y-dropdown anchor="b" open><div role="menuitem">Edit</div><div role="menuitem">Delete</div></a11y-dropdown>`,
  'emergency-dialog': `<a11y-emergency-dialog open><h2>Session expiring</h2><div class="a11y-modal-buttons"><button>Stay</button></div></a11y-emergency-dialog>`,
  floating: `<a11y-floating expandable label="Help"><h2>Need help?</h2></a11y-floating><a11y-floating position="bottom-left" label="New" dismissible><p>Hi</p></a11y-floating>`,
  modal: `<a11y-modal open><h2>Settings</h2><div class="a11y-modal-buttons"><button>Save</button></div></a11y-modal>`,
  'notification-banner': `<a11y-notification-banner></a11y-notification-banner>`,
  popover: `<button id="b">Info</button><a11y-popover anchor="b" placement="right" open><p>Details</p></a11y-popover>`,
  snackbar: `<a11y-snackbar></a11y-snackbar>`,
  tooltip: `<button id="b">Save</button><a11y-tooltip anchor="b" open>Saves</a11y-tooltip>`,
};

/** What a fixture can't say in markup: toasts and banners are shown from JS. */
async function showMessages(page: Page, name: string): Promise<void> {
  if (name !== 'snackbar' && name !== 'notification-banner') return;
  await page.evaluate(async (which) => {
    const m = await import('/dist/browser/all.js' as string);
    if (which === 'snackbar') {
      m.notify('Saved', { type: 'success', actionText: 'Undo', onAction: () => {} });
      m.notify('Top', { position: 'top' });
    } else {
      m.showNotificationBanner('Heads up', { type: 'warning' });
    }
  }, name);
}

/** Every node's computed style (and its ::before/::after), in document order: inside `rootSelector`'s shadow root when given. */
function snapshot(page: Page, shadowHost?: string): Promise<string[]> {
  return page.evaluate(async (host) => {
    await new Promise((r) => setTimeout(r, 400)); // positioning, show delays
    const root: ParentNode = host ? document.querySelector(host)!.shadowRoot! : document.body;
    // Let open transitions end rather than freeze them below: on a slow runner one of the two
    // loads would be caught mid-way, and modals move focus off their wrapper only once theirs
    // ends (on transitionend, or a fallback timer 50ms later), so give that time to run too.
    const transitions = [...root.querySelectorAll('*')]
      .flatMap((el) => el.getAnimations({ subtree: false }))
      .filter((a) => a instanceof CSSTransition);
    if (transitions.length) {
      await Promise.all(transitions.map((a) => a.finished.catch(() => {})));
      await new Promise((r) => setTimeout(r, 100));
    }
    // Per element: document.getAnimations() doesn't reach into shadow roots. `subtree: true`
    // also reaches the element's ::before/::after (an animation met twice is just paused twice).
    for (const el of root.querySelectorAll('*')) {
      for (const a of el.getAnimations({ subtree: true })) {
        a.pause();
        a.currentTime = 0;
      }
    }
    const out: string[] = [];
    for (const el of root.querySelectorAll('*')) {
      for (const pseudo of [null, '::before', '::after']) {
        const cs = getComputedStyle(el, pseudo);
        const props: string[] = [];
        for (let i = 0; i < cs.length; i++) props.push(`${cs[i]}:${cs.getPropertyValue(cs[i]!)}`);
        out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')}${pseudo ?? ''} {${props.join(';')}}`);
      }
    }
    return out;
  }, shadowHost);
}

async function lightDom(page: Page, css: string, name: string): Promise<string[]> {
  await page.goto(`/e2e/css.html?css=${css}`);
  await page.waitForFunction(() => !!customElements.get('a11y-tree'));
  await page.evaluate((markup) => (document.body.innerHTML = markup), FIXTURES[name]!);
  await showMessages(page, name);
  return snapshot(page);
}

async function shadowDom(page: Page, css: string, name: string): Promise<string[]> {
  await page.goto('/e2e/css.html');
  await page.waitForFunction(() => !!customElements.get('a11y-tree'));
  await page.evaluate(
    async ({ href, markup }) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(await (await fetch(`/dist/${href}`)).text());
      const host = document.createElement('div');
      host.id = 'host';
      document.body.append(host);
      const root = host.attachShadow({ mode: 'open' });
      root.adoptedStyleSheets = [sheet];
      root.innerHTML = markup;
    },
    { href: css, markup: FIXTURES[name]! },
  );
  return snapshot(page, '#host');
}

/** The first rule that differs, property by property, for a readable failure. */
function firstDifference(expected: string[], actual: string[]): string | null {
  if (expected.length !== actual.length) return `node count ${actual.length} vs ${expected.length}`;
  for (let i = 0; i < expected.length; i++) {
    if (expected[i] === actual[i]) continue;
    const head = expected[i]!.slice(0, expected[i]!.indexOf('{'));
    const props = (s: string) => s.slice(s.indexOf('{') + 1, -1).split(';');
    const theirs = new Set(props(actual[i]!));
    return `${head}: ${props(expected[i]!).filter((p) => !theirs.has(p)).slice(0, 5).join('; ')}`;
  }
  return null;
}

test.describe('per-element stylesheets match a11y.css', () => {
  for (const name of Object.keys(FIXTURES)) {
    test(`${name} on the page`, async ({ page }) => {
      const expected = await lightDom(page, 'a11y.css', name);
      const actual = await lightDom(page, `css/${name}.css,css/tokens.css`, name);
      expect(firstDifference(expected, actual)).toBeNull();
    });

    // Overlays move to document.body, out of any shadow root: nothing to compare there.
    if (!['blocking-loader', 'context-menu', 'drawer', 'dropdown', 'emergency-dialog', 'floating', 'modal', 'notification-banner', 'popover', 'snackbar', 'tooltip'].includes(name)) {
      test(`${name} adopted in a shadow root`, async ({ page }) => {
        const expected = await shadowDom(page, 'a11y.css', name);
        const actual = await shadowDom(page, `css/${name}.css`, name);
        expect(firstDifference(expected, actual)).toBeNull();
      });
    }
  }
});
