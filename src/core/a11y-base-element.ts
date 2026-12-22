import { STRINGS_CHANGE_EVENT } from './strings-event.js';
import { doc } from './safe-dom.js';

type Listener = [target: EventTarget, type: string, handler: EventListener, options?: AddEventListenerOptions | boolean];

/**
 * Base of every element in this library: the shared toolkit and lifecycle, without rendering.
 * Light DOM only: elements work on real child markup styled by the consumer's own CSS, never a
 * shadow root.
 *
 *   connectedCallback        -> replays properties set before the element was defined, subscribes
 *                               `onStringsChange()`, marks it connected
 *   disconnectedCallback     -> removes every `listen()` listener, then `onDisconnect()`
 *   attributeChangedCallback -> nothing: subclasses react to their `observedAttributes`
 *
 * Three families build on it: `A11yElement` renders its children from attributes,
 * `A11yWrapperElement` enhances the consumer's own markup, and the overlays move themselves into
 * their chrome. Subclasses overriding `connectedCallback` call `super.connectedCallback()` first
 * (or, when they return early for a self-move, right after that check).
 */
export abstract class A11yBaseElement extends HTMLElement {
  protected _connected = false;
  private _listeners: Listener[] = [];
  /** CSS vars `setCssVar()` currently owns → the consumer's inline value it replaced ('' if none). */
  private _cssVarOwned = new Map<string, string>();
  /** The `document` listener `_watchStrings()` added, if any. */
  private _stringsListener: EventListener | null = null;
  /** True while `_moveSelfTo()` reparents this element. */
  private _movingSelf = false;

  connectedCallback(): void {
    this._upgradeProperties();
    this._watchStrings();
    this._connected = true;
  }

  disconnectedCallback(): void {
    this._connected = false;
    this._removeListeners(this._listeners);
    this._listeners = [];
    if (this._stringsListener) doc.removeEventListener(STRINGS_CHANGE_EVENT, this._stringsListener);
    this._stringsListener = null;
    this.onDisconnect?.();
  }

  /** Called for each observed attribute that changes. Nothing here: subclasses react as they need. */
  attributeChangedCallback(_name: string, _oldValue: string | null, _newValue: string | null): void {}

  /** Runs once, after listener cleanup, when the element leaves the DOM. */
  protected onDisconnect?(): void;

  /** Runs after `setStrings()`/`resetStrings()` while connected. Define it to re-apply any built-in string this element shows. */
  protected onStringsChange?(): void;

  /**
   * A property set on the element before its class was defined (e.g.
   * `el.open = true` before a lazy-loaded bundle runs) is an own property
   * that shadows the class accessor. Replay each one through the setter.
   */
  private _upgradeProperties(): void {
    for (let proto = Object.getPrototypeOf(this); proto && proto !== HTMLElement.prototype; proto = Object.getPrototypeOf(proto)) {
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (!Object.prototype.hasOwnProperty.call(this, name) || !Object.getOwnPropertyDescriptor(proto, name)?.set) continue;
        const self = this as unknown as Record<string, unknown>;
        const value = self[name];
        delete self[name];
        self[name] = value;
      }
    }
  }

  /** Subscribes `onStringsChange()` (when defined) to `setStrings()` until disconnect. */
  private _watchStrings(): void {
    if (!this.onStringsChange || this._stringsListener) return;
    this._stringsListener = () => {
      if (this._connected) this.onStringsChange?.();
    };
    doc.addEventListener(STRINGS_CHANGE_EVENT, this._stringsListener);
  }

  /**
   * Whether the connected/disconnected callback running now comes from
   * `_moveSelfTo()`: not a real connect or disconnect, to ignore.
   */
  protected get _isMovingSelf(): boolean {
    return this._movingSelf;
  }

  /**
   * Moves `this` to be the last child of `newParent`, for elements that
   * reparent themselves (overlays into their chrome or `<body>`, floating
   * elements into their stack). Moving a connected custom element to a
   * *different* parent, even an already connected one, still fires
   * `disconnectedCallback` then `connectedCallback` again (the DOM's insertion
   * steps remove the node first; not specific to jsdom). Left unguarded, that
   * nested `connectedCallback` can rerun the very code that moved the element
   * while it is still on the stack: infinite recursion (a real bug this hit
   * once). So such elements move `this` only through here, never a raw
   * `appendChild`/`insertBefore`, and their connected/disconnected callbacks
   * return early while `_isMovingSelf` is true.
   */
  protected _moveSelfTo(newParent: Node): void {
    this._movingSelf = true;
    try {
      newParent.appendChild(this);
    } finally {
      this._movingSelf = false;
    }
  }

  /** `_moveSelfTo()`, but just before `sibling` instead of last in its parent. */
  protected _moveSelfBefore(sibling: ChildNode): void {
    this._movingSelf = true;
    try {
      sibling.before(this);
    } finally {
      this._movingSelf = false;
    }
  }

  /**
   * Runs `callback` once the document has been parsed: now if it already has, else on
   * `DOMContentLoaded`. For work that needs content authored after this element, when it's
   * upgraded mid-parse (its define script loaded synchronously ahead of the markup). Call it from
   * `connectedCallback`: like `listen()`, the wait ends on disconnect, and the next connect asks again.
   */
  protected afterParse(callback: () => void): void {
    if (doc.readyState === 'loading') this.listen(doc, 'DOMContentLoaded', callback, { once: true });
    else callback();
  }

  /** Adds a listener, removed automatically on disconnect. */
  protected listen(target: EventTarget, type: string, handler: EventListener, options?: AddEventListenerOptions | boolean): void {
    target.addEventListener(type, handler, options);
    this._listeners.push([target, type, handler, options]);
  }

  protected _removeListeners(listeners: readonly Listener[]): void {
    for (const [target, type, handler, options] of listeners) target.removeEventListener(type, handler, options);
  }

  /** Dispatches a bubbling CustomEvent from this element. */
  protected emit<T = unknown>(type: string, detail?: T): boolean {
    return this.dispatchEvent(new CustomEvent<T>(type, { bubbles: true, detail: detail as T }));
  }

  // --- small attribute-reflection helpers, shared across components ---

  protected stringAttr(name: string, fallback = ''): string {
    return this.getAttribute(name) ?? fallback;
  }

  protected optionalStringAttr(name: string): string | undefined {
    return this.getAttribute(name) ?? undefined;
  }

  protected boolAttr(name: string): boolean {
    return this.hasAttribute(name);
  }

  /** The attribute as a number; `fallback` when it's missing, empty/blank (`Number('')` would be 0) or not a number. */
  protected numberAttr(name: string, fallback: number): number {
    const value = this.getAttribute(name);
    if (value == null || value.trim() === '') return fallback;
    const parsed = Number(value);
    return Number.isNaN(parsed) ? fallback : parsed;
  }

  protected setBoolAttr(name: string, value: boolean): void {
    if (value) this.setAttribute(name, '');
    else this.removeAttribute(name);
  }

  /**
   * Sets a CSS custom property on this element while `value` is truthy. When
   * it isn't, only a property this method set itself is undone — restored to
   * the consumer's own inline value from before (or removed if there was
   * none) — so a consumer's `style="--a11y-…: …"` survives when the matching
   * attribute is absent.
   */
  protected setCssVar(name: string, value: string | null | undefined): void {
    if (value) {
      if (!this._cssVarOwned.has(name)) this._cssVarOwned.set(name, this.style.getPropertyValue(name));
      this.style.setProperty(name, value);
      return;
    }
    if (!this._cssVarOwned.has(name)) return;
    const previous = this._cssVarOwned.get(name)!;
    this._cssVarOwned.delete(name);
    if (previous) this.style.setProperty(name, previous);
    else this.style.removeProperty(name);
  }
}

export type { Listener as A11yListener };
