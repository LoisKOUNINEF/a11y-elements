import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Stands in for a browser `TrustedHTML`: the DOM's innerHTML setter stringifies it, as jsdom does for any object. */
class FakeTrustedHTML {
  constructor(readonly markup: string) {}
  toString(): string {
    return this.markup;
  }
}

function fakeTrustedTypes() {
  const policies: string[] = [];
  return {
    policies,
    createPolicy: vi.fn((name: string, rules: { createHTML(s: string): string }) => {
      policies.push(name);
      return { createHTML: (s: string) => new FakeTrustedHTML(rules.createHTML(s)) };
    }),
    isHTML: (value: unknown) => value instanceof FakeTrustedHTML,
  };
}

const innerHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;
/** Every value written to an `innerHTML` setter. */
let written: unknown[];
/** Simulates `require-trusted-types-for 'script'`: the setter rejects plain strings. */
let enforce: boolean;

/** The library with fresh module state (no policy created yet). */
async function load() {
  vi.resetModules();
  const template = await import('./template.js');
  const dom = await import('./dom.js');
  return { ...template, ...dom };
}

beforeEach(() => {
  written = [];
  enforce = false;
  Object.defineProperty(Element.prototype, 'innerHTML', {
    ...innerHTML,
    set(this: Element, value: unknown) {
      if (enforce && typeof value === 'string') throw new TypeError("This document requires 'TrustedHTML' assignment.");
      written.push(value);
      innerHTML.set!.call(this, value);
    },
  });
});

afterEach(() => {
  Object.defineProperty(Element.prototype, 'innerHTML', innerHTML);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('with trustedTypes', () => {
  it('creates the a11y-elements policy once, on first use, and writes its output', async () => {
    const tt = fakeTrustedTypes();
    vi.stubGlobal('trustedTypes', tt);
    const { h, raw } = await load();
    expect(tt.createPolicy).not.toHaveBeenCalled(); // lazy: importing doesn't ask for the name

    const p = h('p', null, raw('<b onclick="x">a</b>'));
    const table = h('table', null, raw('<tr><td>1</td></tr>'));
    const markup = String(raw('<i>b</i><script>x</script>'));

    expect(tt.createPolicy).toHaveBeenCalledTimes(1);
    expect(tt.policies).toEqual(['a11y-elements']);
    expect(written.length).toBeGreaterThanOrEqual(3);
    expect(written.every((v) => v instanceof FakeTrustedHTML)).toBe(true);
    // Output is still sanitized after the policy passed it through.
    expect(p.innerHTML).toBe('<b>a</b>');
    expect(table.querySelector('td')?.textContent).toBe('1');
    expect(markup).toBe('<i>b</i>');
  });

  it('never creates a default policy', async () => {
    const tt = fakeTrustedTypes();
    vi.stubGlobal('trustedTypes', tt);
    const { h, raw, trustedRaw } = await load();
    h('div', null, raw('<b>x</b>'), trustedRaw('<i>y</i>'));
    expect(tt.policies).not.toContain('default');
  });

  it('does not pass trustedRaw() strings through the policy', async () => {
    const tt = fakeTrustedTypes();
    vi.stubGlobal('trustedTypes', tt);
    const { h, trustedRaw } = await load();
    h('div', null, trustedRaw('<b onclick="f()">x</b>'));
    expect(tt.createPolicy).not.toHaveBeenCalled();
    expect(written).toEqual(['<b onclick="f()">x</b>']); // a real browser rejects this plain string
  });

  it('writes a host-made TrustedHTML given to trustedRaw() as is, unsanitized', async () => {
    const tt = fakeTrustedTypes();
    vi.stubGlobal('trustedTypes', tt);
    const { h, trustedRaw } = await load();
    const trusted = new FakeTrustedHTML('<b onclick="f()">x</b>');
    const el = h('div', null, trustedRaw(trusted as never));
    expect(written).toEqual([trusted]);
    expect(el.innerHTML).toBe('<b onclick="f()">x</b>');
    expect(String(trustedRaw(trusted as never))).toBe('<b onclick="f()">x</b>');
    expect(tt.createPolicy).not.toHaveBeenCalled();
  });

  function refusingTrustedTypes() {
    const tt = fakeTrustedTypes();
    tt.createPolicy.mockImplementation(() => {
      throw new TypeError('Policy "a11y-elements" disallowed.');
    });
    vi.stubGlobal('trustedTypes', tt);
    return tt;
  }

  it('under enforcement, warns once and stops asking when the policy cannot be created', async () => {
    const tt = refusingTrustedTypes();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { h, raw } = await load();
    enforce = true;

    expect(() => h('p', null, raw('<b>a</b>'))).toThrow(TypeError);
    expect(() => h('p', null, raw('<b>b</b>'))).toThrow(TypeError);

    expect(tt.createPolicy).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("'allow-duplicates'");
  });

  it('without enforcement (a trusted-types list alone), a refused policy is silent and strings still render', async () => {
    const tt = refusingTrustedTypes();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { h, raw } = await load();

    const a = h('p', null, raw('<b onclick="x">a</b>'));
    h('p', null, raw('<b>b</b>'));

    expect(tt.createPolicy).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
    expect(written.filter((v) => v !== '')).toEqual(['<b onclick="x">a</b>', '<b>b</b>']); // '' is the enforcement probe
    expect(a.innerHTML).toBe('<b>a</b>');
  });

  it('keeps a string source next to a TrustedHTML, for copies of the library before 1.1', async () => {
    vi.stubGlobal('trustedTypes', fakeTrustedTypes());
    const { trustedRaw } = await load();
    const markup = trustedRaw(new FakeTrustedHTML('<b onclick="f()">x</b>'));
    const brand = markup as unknown as Record<symbol, unknown>;
    // 1.0.x rawNodes(): a non-string source is "older bundle" markup and gets sanitized.
    expect(brand[Symbol.for('a11y-elements/raw-source')]).toBe('<b onclick="f()">x</b>');
    expect(brand[Symbol.for('a11y-elements/raw-trusted')]).toBe(true);
    expect(markup.__html).toBe('<b onclick="f()">x</b>');
  });
});

describe('a clobbered window.trustedTypes (no Trusted Types in the engine)', () => {
  it('is ignored: no policy, no warning, no throw', async () => {
    // What `window.trustedTypes` returns for `<img id="trustedTypes">` where the browser has none.
    vi.stubGlobal('trustedTypes', document.createElement('img'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { h, raw, trustedRaw } = await load();
    const el = h('div', null, raw('<b onclick="x">a</b>'), trustedRaw({ toString: () => '<i>b</i>' } as never));
    expect(el.innerHTML).toBe('<b>a</b><i>b</i>');
    expect(written.every((v) => typeof v === 'string')).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('without trustedTypes', () => {
  it('writes plain strings and renders as before', async () => {
    expect('trustedTypes' in globalThis).toBe(false);
    const { h, raw, trustedRaw } = await load();
    const el = h('div', null, raw('<b onclick="x">a</b>'), trustedRaw('<i onclick="y">b</i>'));
    expect(written.every((v) => typeof v === 'string')).toBe(true);
    expect(el.innerHTML).toBe('<b>a</b><i onclick="y">b</i>');
    expect(String(raw('<b onclick="x">a</b>'))).toBe('<b>a</b>');
  });

  it('stringifies a non-string trustedRaw() argument, as before', async () => {
    const { trustedRaw } = await load();
    expect(String(trustedRaw({ toString: () => '<b>x</b>' } as never))).toBe('<b>x</b>');
  });
});
