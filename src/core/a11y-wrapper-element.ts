import { A11yBaseElement } from './a11y-base-element.js';

/**
 * Base for elements that enhance real, consumer-authored light-DOM children
 * instead of generating their own markup from a template string — e.g. a
 * `<a11y-picture>` wrapping a real `<picture>`/`<img>`/`<figcaption>`, or
 * `<a11y-select>` wrapping a real `<select>`/`<option>`s.
 *
 * Unlike `A11yElement`, this has no render pipeline (replacing its children
 * would destroy the author's own): it's built on `A11yBaseElement` and
 * re-syncs (`_sync()`) from two sources:
 *
 * - **This element's own observed attributes** (e.g. `label`, `legend`),
 *   listed via `static observedAttributes` same as any other element —
 *   these re-sync *synchronously*, matching every other element in this
 *   library, so `el.setAttribute('label', 'x')` takes effect immediately.
 * - **Everything else** (children added/removed, an attribute changing on
 *   one of *those* children) — light DOM has no `slotchange`, so a
 *   `MutationObserver` is the equivalent, necessarily asynchronous (a real
 *   microtask/task delay after the mutation).
 *
 * `_sync()` runs inside that `MutationObserver` callback, so every DOM write
 * it makes must be guarded (see `core/dom-sync.ts`) — `setAttribute`/
 * `classList.add`/`textContent =` all queue a mutation record even when the
 * value is unchanged, and an unguarded write would retrigger the observer
 * forever.
 */
export abstract class A11yWrapperElement extends A11yBaseElement {
  private _observer: MutationObserver | null = null;
  /** The keys each node was already wired under since the last connect — see `wireOnce()`. */
  private _wiredNodes = new WeakMap<Node, Set<string>>();
  /** Host attributes `attributeChangedCallback` handled since the observer last ran: their records need no sync. */
  private _handledAttrs = new Set<string>();

  override connectedCallback(): void {
    super.connectedCallback();
    this._sync();
    this._observer = new MutationObserver((records) => {
      // A host attribute change this class's `attributeChangedCallback` already synced needs no second
      // sync. One a subclass's override handled without calling `super` still syncs here.
      const handled = this._handledAttrs;
      const needed = records.some((r) => r.target !== this || r.type !== 'attributes' || !handled.has(r.attributeName!));
      handled.clear();
      if (needed) this._sync();
    });
    this._observer.observe(this, this.observerInit());
  }

  override disconnectedCallback(): void {
    this._observer?.disconnect(); // drops its pending records…
    this._observer = null;
    this._handledAttrs.clear(); // …so what they would have skipped too
    super.disconnectedCallback(); // removes every `listen()` listener…
    this._wiredNodes = new WeakMap(); // …so the next connect must wire them again
  }

  override attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (!this._connected) return;
    this._handledAttrs.add(name);
    if (oldValue !== newValue) this._sync();
  }

  /**
   * Runs `wire` the first time `node` is seen since this element was last
   * connected. `_sync()` runs on every mutation, so listener setup must be
   * idempotent — but those listeners (added via `listen()`) are all removed
   * on disconnect, so the "already wired" memory must reset with them, or a
   * reparented element (disconnect + connect) would silently stop firing.
   *
   * `key` tells apart independent wirings of the same node, such as a base
   * class's and a subclass's listeners on the host: each runs once.
   */
  protected wireOnce(node: Node, wire: () => void, key = ''): void {
    const keys = this._wiredNodes.get(node) ?? new Set<string>();
    if (keys.has(key)) return;
    this._wiredNodes.set(node, keys.add(key));
    wire();
  }

  /** What to watch for changes worth re-syncing on. Override for a narrower/wider scope. */
  protected observerInit(): MutationObserverInit {
    return { childList: true, subtree: true, attributes: true };
  }

  /** Re-derive this element's own attributes/classes from its current children. */
  protected abstract _sync(): void;
}
