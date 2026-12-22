// Internal: not re-exported from `a11y-elements/core`.

/**
 * Keeps an overlay wired to the element it's attached to (an anchor, a trigger), whichever element
 * that currently is. Found by id, it can change without the overlay being told: a framework
 * re-renders the trigger as a new element with the same id, the trigger is added after the overlay,
 * or an element gets the id later. One page-wide `MutationObserver`, running only while a binding is
 * active, re-resolves every active binding after such changes, before the user can interact.
 * It also watches the shadow root a binding's overlay sits in (see `scope`): mutations inside a
 * shadow root never reach an observer on the document.
 *
 * Every binding re-resolves after each mutation batch, overlays closed included (a trigger's
 * listeners are needed then too). Measured with 200 tooltips: 20-60 µs a batch in Chromium,
 * Firefox and WebKit, so the lookups aren't narrowed to the batch's ids.
 */
import { doc } from './safe-dom.js';

export interface AnchorBindingOptions {
  /** The element to bind to now (`null`: none). */
  resolve: () => HTMLElement | null;
  /** Wires the element: listeners, ARIA. */
  bind: (el: HTMLElement) => void;
  /** Undoes `bind()`; also runs on an element already removed from the page. */
  unbind: (el: HTMLElement) => void;
  /** The shadow root the element is looked up in, if any (the document is always watched). */
  scope?: () => Node | null;
}

export class AnchorBinding {
  private _element: HTMLElement | null = null;
  private _active = false;
  /** The shadow root watched for this binding, if any. */
  private _scope: Node | null = null;

  constructor(private readonly _options: AnchorBindingOptions) {}

  /** The shadow root watched for this binding, if any. */
  get scope(): Node | null {
    return this._scope;
  }

  /** The element currently bound. */
  get element(): HTMLElement | null {
    return this._element;
  }

  /** Binds to the element `resolve()` gives, if it changed, and keeps following it until `release()`. */
  sync(): void {
    const scope = this._options.scope?.() ?? null;
    if (!this._active || scope !== this._scope) {
      this._active = true;
      this._scope = scope;
      watch(this);
    }
    const next = this._options.resolve();
    if (next === this._element) return;
    this._unbind();
    if (!next) return;
    this._element = next;
    this._options.bind(next);
  }

  /** Unbinds and stops following (the overlay is gone). */
  release(): void {
    this._unbind();
    if (!this._active) return;
    this._active = false;
    this._scope = null;
    unwatch(this);
  }

  private _unbind(): void {
    const el = this._element;
    if (!el) return;
    this._element = null;
    this._options.unbind(el);
  }
}

/** Each active binding, with the shadow root it watches (`null`: the document only). */
const active = new Map<AnchorBinding, Node | null>();
let observer: MutationObserver | null = null;
/** The nodes `observer` observes now: the document, plus the shadow roots in use. */
let observed = new Set<Node>();

const OBSERVE: MutationObserverInit = { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] };

function watch(binding: AnchorBinding): void {
  active.set(binding, binding.scope);
  refresh();
}

function unwatch(binding: AnchorBinding): void {
  active.delete(binding);
  refresh();
}

/** Observes the document and every scope in use; stops once no binding is active. */
function refresh(): void {
  if (typeof MutationObserver === 'undefined') return;
  if (!active.size) {
    observer?.disconnect();
    observer = null;
    observed = new Set();
    return;
  }
  const wanted = new Set<Node>([doc.documentElement]);
  for (const scope of active.values()) if (scope) wanted.add(scope);
  observer ??= new MutationObserver(() => {
    for (const each of Array.from(active.keys())) each.sync();
  });
  // A node can't be unobserved alone: start over when one is no longer wanted.
  if ([...observed].some((node) => !wanted.has(node))) {
    observer.disconnect();
    observed = new Set();
  }
  for (const node of wanted) {
    if (observed.has(node)) continue;
    observer.observe(node, OBSERVE);
    observed.add(node);
  }
}
