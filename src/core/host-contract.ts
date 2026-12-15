/**
 * The host contract's test suite (`a11y-elements/core/host-contract`): run it
 * against a replacement for `a11y-elements/core/host` to check it does what the
 * library relies on. It takes the test runner's `describe`/`it`/`expect` instead
 * of importing one, and imports nothing itself, so it loads in plain Node ESM
 * and runs under Vitest, Jest, Jasmine or testin-nutin, given a DOM
 * (jsdom, happy-dom…) once the tests run.
 *
 * Its assertions use only `toBe`, `toEqual`, `toContain`, `toBeTruthy`,
 * `toBeFalsy` and `.not`.
 *
 * ```js
 * import * as host from '../src/core/a11y-host.js';
 * import { runHostContract } from 'a11y-elements/core/host-contract';
 * runHostContract(host, { describe, it, expect }, { trustedRawSanitized: true });
 * ```
 */

/** The part of a host module the suite exercises. */
export interface HostUnderTest {
  raw(value: string): unknown;
  trustedRaw(value: string): unknown;
  isRaw(value: unknown): boolean;
  rawNodes(value: never, parent: Node | null): Node[];
}

interface Matchers {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toContain(expected: unknown): void;
  toBeTruthy(): void;
  toBeFalsy(): void;
}

/** The test runner's globals. */
export interface ContractTestApi {
  describe(name: string, fn: () => void): void;
  it(name: string, fn: () => void): void;
  expect(actual: unknown): Matchers & { not: Matchers };
}

export interface HostContractOptions {
  /**
   * The host sanitizes `trustedRaw()` markup too (Nutin does): it then only has
   * to keep the `id`/`name` values `raw()` drops, while event handlers,
   * `javascript:` URLs and `<script>` still go. Default: it's inserted as is.
   */
  trustedRawSanitized?: boolean;
}

/** The brand of `raw()`/`trustedRaw()` values, shared by every copy of a11y-elements. */
const BRAND = {
  raw: 'a11y-elements/raw',
  source: 'a11y-elements/raw-source',
  trusted: 'a11y-elements/raw-trusted',
} as const;

/** A `raw()`/`trustedRaw()` value as another copy of a11y-elements makes it (only the brand, no class). */
function foreignMarkup(source: string, trusted: boolean): object {
  return {
    [Symbol.for(BRAND.raw)]: true,
    [Symbol.for(BRAND.source)]: source,
    [Symbol.for(BRAND.trusted)]: trusted,
    get __html() {
      return source;
    },
    toString() {
      return source;
    },
  };
}

export function runHostContract(host: HostUnderTest, { describe, it, expect }: ContractTestApi, options: HostContractOptions = {}): void {
  const sanitizesTrusted = !!options.trustedRawSanitized;

  /** Inserts `value`'s nodes, parsed for a `parentTag` parent, into a detached container, to inspect them. */
  function render(value: unknown, parentTag = 'div'): HTMLElement {
    const parent = document.createElement(parentTag);
    const container = document.createElement(parentTag);
    container.append(...host.rawNodes(value as never, parent));
    return container;
  }

  describe('a11y-elements host contract', () => {
    describe('isRaw()', () => {
      it('recognizes raw() and trustedRaw()', () => {
        expect(host.isRaw(host.raw('<b>x</b>'))).toBe(true);
        expect(host.isRaw(host.trustedRaw('<b>x</b>'))).toBe(true);
      });

      it("recognizes another copy's raw() and trustedRaw() through the Symbol.for brand", () => {
        expect(host.isRaw(foreignMarkup('<b>x</b>', false))).toBe(true);
        expect(host.isRaw(foreignMarkup('<b>x</b>', true))).toBe(true);
      });

      it('takes nothing else for markup: strings, null, undefined, numbers, nodes, { __html } objects', () => {
        for (const value of ['<b>x</b>', null, undefined, 42, { __html: '<b>x</b>' }, { toString: () => '<b>x</b>' }]) {
          expect(host.isRaw(value)).toBe(false);
        }
        expect(host.isRaw(document.createElement('b'))).toBe(false);
      });
    });

    describe('rawNodes(raw())', () => {
      it('parses the markup into elements', () => {
        const out = render(host.raw('<b>bold</b> and <i>italic</i>'));
        expect(out.querySelector('b')?.textContent).toBe('bold');
        expect(out.querySelector('i')?.textContent).toBe('italic');
        expect(out.textContent).toBe('bold and italic');
      });

      it('returns detached nodes and leaves the parent untouched', () => {
        const parent = document.createElement('div');
        document.body.append(parent);
        try {
          const nodes = host.rawNodes(host.raw('<b>x</b>') as never, parent);
          expect(nodes.length).toBe(1);
          expect(nodes[0]!.isConnected).toBe(false);
          expect(parent.childNodes.length).toBe(0);
        } finally {
          parent.remove();
        }
      });

      it('drops event handler attributes', () => {
        const out = render(host.raw('<img src="x.png" onerror="alert(1)" alt="pic"><b onclick="alert(2)" ONMOUSEOVER="alert(3)">x</b>'));
        const img = out.querySelector('img');
        expect(!!img).toBe(true);
        expect(img!.getAttribute('alt')).toBe('pic');
        expect(img!.hasAttribute('onerror')).toBe(false);
        expect(out.querySelector('b')!.attributes.length).toBe(0);
      });

      it('drops <script>, <style>, <link>, <base>, <meta> and <noscript>', () => {
        for (const tag of ['script', 'style', 'link', 'base', 'meta', 'noscript']) {
          const markup = ['link', 'base', 'meta'].includes(tag) ? `<${tag} href="/x">` : `<${tag}>x</${tag}>`;
          const out = render(host.raw(`<p>kept</p>${markup}`));
          expect(out.querySelector(tag)).toBeFalsy();
          expect(out.querySelector('p')?.textContent).toBe('kept');
        }
      });

      it('drops javascript: URLs, also with tabs or newlines in the scheme, and keeps others', () => {
        const out = render(
          host.raw('<a id="a1" href="javascript:alert(1)">1</a><a id="a2" href="java\tscript:alert(1)">2</a><a id="a3" href=" JAVASCRIPT:alert(1)">3</a><a id="a4" href="https://example.com/">4</a><form id="f1" action="javascript:alert(1)"></form>'),
        );
        expect(out.querySelector('#a1')!.hasAttribute('href')).toBe(false);
        expect(out.querySelector('#a2')!.hasAttribute('href')).toBe(false);
        expect(out.querySelector('#a3')!.hasAttribute('href')).toBe(false);
        expect(out.querySelector('#a4')!.getAttribute('href')).toBe('https://example.com/');
        expect(out.querySelector('#f1')!.hasAttribute('action')).toBe(false);
      });

      it('drops srcdoc and data: frame sources', () => {
        const out = render(host.raw('<iframe id="i1" srcdoc="<script>alert(1)</script>"></iframe><iframe id="i2" src="data:text/html,<script>alert(1)</script>"></iframe>'));
        const frames = out.querySelectorAll('iframe');
        for (const frame of Array.from(frames)) {
          expect(frame.hasAttribute('srcdoc')).toBe(false);
          expect((frame.getAttribute('src') ?? '').toLowerCase().startsWith('data:')).toBe(false);
        }
      });

      it('drops SVG animations that rewrite a URL attribute', () => {
        const out = render(host.raw('<svg><a><animate attributeName="href" values="javascript:alert(1)"></animate><set attributeName="xlink:href" to="javascript:alert(1)"></set><text>x</text></a></svg>'));
        expect(out.querySelector('animate')).toBeFalsy();
        expect(out.querySelector('set')).toBeFalsy();
        expect(out.querySelector('text')?.textContent).toBe('x');
      });

      it('drops id/name values that would shadow a document or form built-in', () => {
        const out = render(host.raw('<img name="createElement" alt="a"><form><input name="action"></form><div id="body">b</div><div id="note">c</div>'));
        expect(out.querySelector('img')!.hasAttribute('name')).toBe(false);
        expect(out.querySelector('input')!.hasAttribute('name')).toBe(false);
        expect(out.querySelector('#body')).toBeFalsy();
        expect(out.querySelector('#note')?.textContent).toBe('c');
      });

      it('parses in the context of the parent: <tr> under a <tbody>, SVG under an <svg>', () => {
        const rows = host.rawNodes(host.raw('<tr><td>cell</td></tr>') as never, document.createElement('tbody'));
        expect((rows[0] as Element | undefined)?.localName).toBe('tr');

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const shapes = host.rawNodes(host.raw('<circle r="1"></circle>') as never, svg);
        expect((shapes[0] as Element | undefined)?.namespaceURI).toBe('http://www.w3.org/2000/svg');
      });

      it("sanitizes another copy's raw() from its source", () => {
        const out = render(foreignMarkup('<img src="x.png" onerror="alert(1)" name="createElement"><script>alert(2)</script>', false));
        expect(!!out.querySelector('img')).toBe(true);
        expect(out.querySelector('img')!.hasAttribute('onerror')).toBe(false);
        expect(out.querySelector('img')!.hasAttribute('name')).toBe(false);
        expect(out.querySelector('script')).toBeFalsy();
      });
    });

    describe(sanitizesTrusted ? 'rawNodes(trustedRaw()): sanitized, names kept' : 'rawNodes(trustedRaw()): as is', () => {
      const MARKUP = '<button type="button" onclick="go()" name="createElement">Go</button><div id="body">b</div>';

      for (const [label, make] of [
        ['trustedRaw()', (s: string) => host.trustedRaw(s)],
        ["another copy's trustedRaw()", (s: string) => foreignMarkup(s, true)],
      ] as const) {
        it(`${label} keeps id/name values that raw() drops`, () => {
          const out = render(make(MARKUP));
          expect(out.querySelector('button')!.getAttribute('name')).toBe('createElement');
          expect(out.querySelector('#body')?.textContent).toBe('b');
        });

        it(sanitizesTrusted ? `${label} still loses event handlers, javascript: URLs and <script>` : `${label} keeps everything`, () => {
          const out = render(make(`${MARKUP}<a href="javascript:void 0">x</a><script>/* s */</script>`));
          expect(out.querySelector('button')!.hasAttribute('onclick')).toBe(!sanitizesTrusted);
          expect(out.querySelector('a')!.hasAttribute('href')).toBe(!sanitizesTrusted);
          expect(!!out.querySelector('script')).toBe(!sanitizesTrusted);
        });
      }
    });
  });
}
