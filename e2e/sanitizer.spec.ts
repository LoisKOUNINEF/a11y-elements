import { expect, test } from '@playwright/test';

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
