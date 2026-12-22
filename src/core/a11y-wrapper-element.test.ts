import { afterEach, describe, expect, it } from 'vitest';
import { A11yWrapperElement } from './a11y-wrapper-element.js';

class WireProbe extends A11yWrapperElement {
  calls: string[] = [];
  protected override _sync(): void {
    this.wireOnce(this, () => this.calls.push('base'));
    this.wireOnce(this, () => this.calls.push('sub'), 'sub');
    this.wireOnce(this, () => this.calls.push('sub again'), 'sub');
  }
}
customElements.define('wire-probe', WireProbe);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('A11yWrapperElement.wireOnce', () => {
  it('runs each (node, key) wiring once, keyed wirings of the same node independently', async () => {
    const el = document.createElement('wire-probe') as WireProbe;
    document.body.append(el);
    el.append(document.createElement('span')); // another sync
    await Promise.resolve();
    expect(el.calls).toEqual(['base', 'sub']);
  });

  it('wires again after a reconnect', () => {
    const el = document.createElement('wire-probe') as WireProbe;
    document.body.append(el);
    el.remove();
    document.body.append(el);
    expect(el.calls).toEqual(['base', 'sub', 'base', 'sub']);
  });
});

class SyncCounter extends A11yWrapperElement {
  static get observedAttributes(): string[] {
    return ['mode'];
  }
  syncs = 0;
  protected override _sync(): void {
    this.syncs++;
  }
}
customElements.define('sync-counter', SyncCounter);

describe('A11yWrapperElement sync', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('syncs once for a change of its own observed attribute, not again from the observer', async () => {
    const el = document.createElement('sync-counter') as SyncCounter;
    document.body.append(el);
    await flush();
    el.syncs = 0;
    el.setAttribute('mode', 'a');
    await flush();
    expect(el.syncs).toBe(1);
  });

  it('still syncs from the observer for children and its other attributes', async () => {
    const el = document.createElement('sync-counter') as SyncCounter;
    document.body.append(el);
    await flush();
    el.syncs = 0;
    el.append(document.createElement('span'));
    await flush();
    expect(el.syncs).toBe(1);
    el.setAttribute('aria-label', 'Name');
    await flush();
    expect(el.syncs).toBe(2);
  });
});

class NoSuperOverride extends SyncCounter {
  // Overrides without calling super, as a subclass could in 1.6.
  override attributeChangedCallback(): void {}
}
customElements.define('no-super-override', NoSuperOverride);

describe('A11yWrapperElement — a subclass whose attributeChangedCallback skips super', () => {
  it('still syncs from the observer for a change of its own observed attribute', async () => {
    const el = document.createElement('no-super-override') as NoSuperOverride;
    document.body.append(el);
    el.syncs = 0;
    el.setAttribute('mode', 'b');
    await Promise.resolve();
    expect(el.syncs).toBe(1);
  });
});
