import { afterEach, describe, expect, it, vi } from 'vitest';
import { A11yBaseElement } from './a11y-base-element.js';
import { STRINGS_CHANGE_EVENT } from './strings.js';

class TestBase extends A11yBaseElement {
  static get observedAttributes(): string[] {
    return ['label'];
  }

  connects = 0;
  changes: string[] = [];
  stringChanges = 0;
  private _label = '';

  get label(): string {
    return this._label;
  }
  set label(value: string) {
    this._label = value;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.connects++;
  }

  override attributeChangedCallback(name: string): void {
    this.changes.push(name);
  }

  protected override onStringsChange(): void {
    this.stringChanges++;
  }

  testListen(target: EventTarget, type: string, handler: EventListener): void {
    this.listen(target, type, handler);
  }

  get connected(): boolean {
    return this._connected;
  }
}
customElements.define('test-a11y-base-element', TestBase);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('A11yBaseElement', () => {
  it('renders nothing: the children stay as authored', () => {
    const el = document.createElement('test-a11y-base-element') as TestBase;
    el.innerHTML = '<p>mine</p>';
    document.body.appendChild(el);
    expect(el.innerHTML).toBe('<p>mine</p>');
    expect(el.connected).toBe(true);
  });

  it('keeps listen() listeners through attribute changes, and removes them on disconnect', () => {
    const el = document.body.appendChild(document.createElement('test-a11y-base-element')) as TestBase;
    const handler = vi.fn();
    el.testListen(document, 'test-ping', handler);
    el.setAttribute('label', 'x');
    document.dispatchEvent(new Event('test-ping'));
    expect(handler).toHaveBeenCalledTimes(1);
    el.remove();
    document.dispatchEvent(new Event('test-ping'));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(el.connected).toBe(false);
  });

  it('replays a property set before the element was defined through its setter', () => {
    const el = document.createElement('test-a11y-base-element-late') as TestBase & { label: string };
    el.label = 'early';
    document.body.appendChild(el);
    customElements.define('test-a11y-base-element-late', class extends TestBase {});
    expect(Object.prototype.hasOwnProperty.call(el, 'label')).toBe(false);
    expect(el.label).toBe('early');
  });

  it('calls onStringsChange() while connected only', () => {
    const el = document.body.appendChild(document.createElement('test-a11y-base-element')) as TestBase;
    document.dispatchEvent(new Event(STRINGS_CHANGE_EVENT));
    el.remove();
    document.dispatchEvent(new Event(STRINGS_CHANGE_EVENT));
    expect(el.stringChanges).toBe(1);
  });
});

class ParseProbe extends A11yBaseElement {
  ran = 0;
  override connectedCallback(): void {
    super.connectedCallback();
    this.afterParse(() => this.ran++);
  }
}
customElements.define('test-a11y-parse-probe', ParseProbe);

describe('A11yBaseElement — afterParse()', () => {
  afterEach(() => vi.restoreAllMocks());

  it('waits for DOMContentLoaded while the document is loading', () => {
    vi.spyOn(Document.prototype, 'readyState', 'get').mockReturnValue('loading'); // `doc` reads the prototype's getter
    const el = document.body.appendChild(new ParseProbe());
    expect(el.ran).toBe(0);
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(el.ran).toBe(1);
    el.remove();
  });

  it('drops the callback of an element removed before the document is parsed', () => {
    vi.spyOn(Document.prototype, 'readyState', 'get').mockReturnValue('loading'); // `doc` reads the prototype's getter
    const el = document.body.appendChild(new ParseProbe());
    el.remove();
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(el.ran).toBe(0);
  });

  it('runs now once the document is parsed', () => {
    const el = document.body.appendChild(new ParseProbe());
    expect(el.ran).toBe(1);
    el.remove();
  });
});
