import { A11yBaseElement, type A11yListener } from './a11y-base-element.js';

/**
 * An element that renders its children from its attributes: the base of the simple components
 * (progress, spinner, avatar…), and the one to subclass for your own. Built on `A11yBaseElement`,
 * which has the shared toolkit (`listen()`, `emit()`, attribute helpers, `setCssVar()`…).
 *
 *   connectedCallback        -> first update()
 *   attributeChangedCallback -> update() for any observed attribute change
 *   update()                 -> onBeforeRender() -> render() -> onAfterRender()
 *
 * Subclasses list attributes to watch via `static observedAttributes` and
 * implement `render()` to return the element's children as nodes (or `null`
 * to keep the consumer's own children as they are). Attribute/
 * property setters that need to reflect into the DOM should just mutate the
 * attribute — `attributeChangedCallback` re-renders synchronously while
 * connected, so state and DOM never drift out of sync across a render.
 *
 * A listener added with `listen()` during a render (typically in `onAfterRender()`, on nodes it
 * just built) is removed at the next render, which adds it again; any other lasts until disconnect.
 */
export abstract class A11yElement extends A11yBaseElement {
  private _updating = false;
  /** Listeners added during the last render: the next one replaces them. */
  private _renderListeners: A11yListener[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    this.update();
  }

  override disconnectedCallback(): void {
    this._removeListeners(this._renderListeners);
    this._renderListeners = [];
    super.disconnectedCallback();
  }

  override attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue || !this._connected) return;
    this.update();
  }

  protected override listen(target: EventTarget, type: string, handler: EventListener, options?: AddEventListenerOptions | boolean): void {
    if (!this._updating) {
      super.listen(target, type, handler, options);
      return;
    }
    target.addEventListener(type, handler, options);
    this._renderListeners.push([target, type, handler, options]);
  }

  protected update(): void {
    // Re-entrancy guard: a listener/hook that itself mutates an observed
    // attribute during render must not trigger a nested render.
    if (this._updating) return;
    this._updating = true;
    try {
      this._removeListeners(this._renderListeners);
      this._renderListeners = [];
      this.onBeforeRender?.();
      const rendered = this.render();
      if (rendered !== null) {
        const nodes = Array.isArray(rendered) ? rendered : [rendered as Node];
        // The same nodes already in place stay put: no removal for focus or assistive tech to lose track of.
        if (!sameChildren(this, nodes)) this.replaceChildren(...nodes);
      }
      this.onAfterRender?.();
    } finally {
      this._updating = false;
    }
  }

  /**
   * Returns the nodes that replace the children on every render (build them
   * with `h()`), or `null` to leave the children untouched. Returning the
   * same nodes as last time keeps them in place, so an element can create its
   * nodes once and only patch their attributes and text on each render.
   */
  protected abstract render(): Node | readonly Node[] | null;

  /** Runs before `render()`. Typical use: set root-level classes/ARIA/CSS custom properties. */
  protected onBeforeRender?(): void;

  /** Runs after `render()` replaces the children. Typical use: query into fresh markup, wire listeners, set DOM-only properties. */
  protected onAfterRender?(): void;
}

function sameChildren(parent: Node, nodes: readonly Node[]): boolean {
  const current = parent.childNodes;
  return current.length === nodes.length && nodes.every((node, i) => current[i] === node);
}
