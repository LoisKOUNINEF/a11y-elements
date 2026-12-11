/**
 * Keeps an overlay wired to the element it's attached to (an anchor, a trigger), whichever element
 * that currently is. Found by id, it can change without the overlay being told: a framework
 * re-renders the trigger as a new element with the same id, the trigger is added after the overlay,
 * or an element gets the id later. One page-wide `MutationObserver`, running only while a binding is
 * active, re-resolves every active binding after such changes, before the user can interact.
 */
import { doc } from '../../core/safe-dom.js';

export interface AnchorBindingOptions {
  /** The element to bind to now (`null`: none). */
  resolve: () => HTMLElement | null;
  /** Wires the element: listeners, ARIA. */
  bind: (el: HTMLElement) => void;
  /** Undoes `bind()`; also runs on an element already removed from the page. */
  unbind: (el: HTMLElement) => void;
}

export class AnchorBinding {
  private _element: HTMLElement | null = null;
  private _active = false;

  constructor(private readonly _options: AnchorBindingOptions) {}

  /** The element currently bound. */
  get element(): HTMLElement | null {
    return this._element;
  }

  /** Binds to the element `resolve()` gives, if it changed, and keeps following it until `release()`. */
  sync(): void {
    if (!this._active) {
      this._active = true;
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
    unwatch(this);
  }

  private _unbind(): void {
    const el = this._element;
    if (!el) return;
    this._element = null;
    this._options.unbind(el);
  }
}

const active = new Set<AnchorBinding>();
let observer: MutationObserver | null = null;

function watch(binding: AnchorBinding): void {
  active.add(binding);
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver(() => {
    for (const each of Array.from(active)) each.sync();
  });
  observer.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] });
}

function unwatch(binding: AnchorBinding): void {
  active.delete(binding);
  if (active.size || !observer) return;
  observer.disconnect();
  observer = null;
}
