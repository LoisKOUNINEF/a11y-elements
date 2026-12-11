import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { announce } from '../../core/announce.js';
import { syncAttr, syncClass } from '../../core/dom-sync.js';
import { nextId } from '../../core/ids.js';
import { call, doc } from '../../core/safe-dom.js';
import { formatString, getString } from '../../core/strings.js';

export type TreeSelection = 'none' | 'single' | 'multiple';

/** `a11y-tree-toggle`'s detail: fired after a parent opened or closed, from the user or the API. */
export interface TreeToggleDetail {
  item: HTMLElement;
  key: string;
  expanded: boolean;
}

/** `a11y-tree-activate`'s detail: Enter, or a click on the item's label. */
export interface TreeActivateDetail {
  item: HTMLElement;
  key: string;
}

/** `a11y-tree-change`'s detail: the user changed the selection (`selection="single"` or `"multiple"`). */
export interface TreeChangeDetail {
  /** The item the user acted on (for a range: the one that ends it). */
  item: HTMLElement;
  key: string;
  /** Every selected key, as `selectedKeys` gives them. */
  selected: string[];
}

/** The tree's shape, read once per sync (see `_index`). */
interface TreeIndex {
  parents: Map<HTMLElement, HTMLElement | null>;
  siblings: Map<HTMLElement | null, HTMLElement[]>;
  /** The item's ancestors, nearest first. */
  ancestors(item: HTMLElement): HTMLElement[];
}

const ITEM = '[data-tree-item]';
const TYPEAHEAD_MS = 500;
const FOCUSABLE_TOGGLE = 'button, a[href], input, select, textarea, summary, [tabindex]';

/** An item's own key (`data-tree-item="key"`), or '' when it has none. */
function keyOf(item: Element): string {
  return item.getAttribute('data-tree-item') ?? '';
}

/**
 * Enhances real, consumer-authored nested lists into the WAI-ARIA Tree View
 * pattern:
 *
 * - `role="tree"` on the list holding the first-level items (named by
 *   `label`, unless it has `aria-labelledby`), `role="treeitem"` on each
 *   `[data-tree-item]`, `role="group"` on each `[data-tree-group]`, with
 *   `aria-level`/`aria-setsize`/`aria-posinset` computed from the nesting.
 *   Each item is named by its `[data-tree-label]` (`aria-labelledby`), not by
 *   its whole subtree's text.
 * - A parent is an item with child items in its group, or marked
 *   `data-tree-parent` while its children aren't rendered yet (lazy). Only
 *   parents get `aria-expanded`; a collapsed parent's group is `hidden`.
 *   `data-tree-expanded` sets an item's initial state.
 * - One Tab stop (roving `tabindex`). Up/Down move over the visible items,
 *   Right opens a parent or goes to its first child, Left closes it or goes to
 *   its parent (both swapped in right-to-left text), Home/End, `*` opens every
 *   sibling, typing a label's first letters moves to it, Enter activates. With
 *   `selection="single"`, Enter, Space and a click also select (`selected`).
 *   With `selection="multiple"` (`selectedKeys`), Space and a click toggle an
 *   item; Shift+Space/click, Shift+arrows and Ctrl+Shift+Home/End add ranges,
 *   Ctrl/Cmd+A adds every visible item, or, when all are selected, unselects every key.
 *   Focus moves never change the selection.
 * - Focus and open state follow each item's key, so they survive the consumer
 *   re-rendering items (with the same keys). An item that disappears, or ends
 *   up in a closed group, hands focus to its nearest visible ancestor.
 *
 * Works inside an open shadow root. Elements inside a nested `<a11y-tree>`
 * belong to that one.
 *
 * ```html
 * <a11y-tree label="Files">
 *   <ul>
 *     <li data-tree-item="src" data-tree-expanded>
 *       <span data-tree-label><span data-tree-toggle></span>src</span>
 *       <ul data-tree-group>
 *         <li data-tree-item="src/index.ts"><span data-tree-label>index.ts</span></li>
 *       </ul>
 *     </li>
 *     <li data-tree-item="docs" data-tree-parent><span data-tree-label><span data-tree-toggle></span>docs</span></li>
 *   </ul>
 * </a11y-tree>
 * ```
 */
export class TreeElement extends A11yWrapperElement {
  static get observedAttributes(): string[] {
    return ['label', 'selection', 'selected'];
  }

  /** Called after a parent opens or closes, from the user or the API: render a lazy parent's children here. */
  declare onToggle?: (item: HTMLElement, expanded: boolean) => void;
  /** Called when the user activates an item: Enter, or a click on its label. */
  declare onActivate?: (item: HTMLElement) => void;
  /** Called when the user changes the selection, not by `selected` / `selectedKeys`: the item acted on, and every selected key. */
  declare onChange?: (key: string, selected: string[]) => void;

  /** Open state by key, and by element for items without one. */
  private _expandedKeys = new Set<string>();
  private _expandedEls = new WeakMap<Element, boolean>();
  /** Items whose `data-tree-expanded` was already read: it's the initial state only. */
  private _seenKeys = new Set<string>();
  private _seenEls = new WeakSet<Element>();
  /** `selection="multiple"`: the selected keys, kept for items not rendered now (closed, lazy, re-rendered). */
  private _selectedKeys = new Set<string>();
  /** Where a range starts (Shift+Space, Shift+click): the last item toggled. */
  private _anchor: string | null = null;
  /** The mode at the last sync: entering `multiple` seeds the set from `selected`. */
  private _lastSelection: TreeSelection | null = null;
  /** The roving focus: the item, then its ancestors, each with its key, so it can be found again after a re-render. */
  private _focusTrail: { el: HTMLElement; key: string }[] = [];
  /** Whether focus was on one of the items, last we knew: an item removed while focused moves focus on. */
  private _hadFocus = false;
  private _root: HTMLElement | null = null;
  private _syncing = false;
  private _typeahead = '';
  private _typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

  get selection(): TreeSelection {
    const value = this.getAttribute('selection');
    return value === 'single' || value === 'multiple' ? value : 'none';
  }

  set selection(value: TreeSelection) {
    this.setAttribute('selection', value);
  }

  /** The selected item's key (`selection="single"`), or ''. */
  get selected(): string {
    return this.getAttribute('selected') ?? '';
  }

  set selected(key: string) {
    if (key) this.setAttribute('selected', key);
    else this.removeAttribute('selected');
  }

  /**
   * The selected keys. With `selection="multiple"`: in tree order (rendered
   * items first, then selected keys not rendered now). With `single`: the
   * `selected` key, if any. Setting it replaces the selection, without an event.
   */
  get selectedKeys(): string[] {
    if (this.selection === 'single') return this.selected ? [this.selected] : [];
    if (this.selection !== 'multiple') return [];
    const rendered = this._items().map(keyOf).filter((key) => key && this._selectedKeys.has(key));
    const shown = new Set(rendered);
    return [...rendered, ...[...this._selectedKeys].filter((key) => !shown.has(key))];
  }

  set selectedKeys(keys: string[]) {
    if (this.selection === 'single') {
      this.selected = keys[0] ?? '';
      return;
    }
    this._selectedKeys = new Set(keys.filter(Boolean));
    this._sync();
  }

  /** Opens a parent (by element or key). Fires `a11y-tree-toggle` when it changes. */
  expand(item: HTMLElement | string): void {
    const el = this._resolve(item);
    if (el) this._setExpanded([el], true);
  }

  /** Closes a parent (by element or key). Focus inside it moves to it. Fires `a11y-tree-toggle` when it changes. */
  collapse(item: HTMLElement | string): void {
    const el = this._resolve(item);
    if (el) this._setExpanded([el], false);
  }

  /** Opens every parent rendered now. Children rendered later start closed, unless marked `data-tree-expanded`. */
  expandAll(): void {
    this._setExpanded(this._items(), true);
  }

  /** Closes every parent. */
  collapseAll(): void {
    this._setExpanded(this._items(), false);
  }

  /** Opens the item's ancestors and scrolls it into view. Returns whether the item is in this tree. */
  reveal(item: HTMLElement | string): boolean {
    const el = this._resolve(item);
    if (!el) return false;
    this._setExpanded(this._ancestors(el).reverse(), true);
    (this._labelOf(el) ?? el).scrollIntoView?.({ block: 'nearest' });
    return true;
  }

  /** Reveals the item and moves focus to it. */
  focusItem(item: HTMLElement | string): void {
    const el = this._resolve(item);
    if (!el || !this.reveal(el)) return;
    this._setFocused(el);
    this._sync();
    el.focus();
  }

  protected override onDisconnect(): void {
    clearTimeout(this._typeaheadTimer);
    this._typeahead = '';
    this._hadFocus = false;
  }

  /** Only the markers: this element's own writes (roles, `aria-*`, `tabindex`, `hidden`, ids) don't wake it. */
  protected override observerInit(): MutationObserverInit {
    return {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-tree-item', 'data-tree-parent', 'data-tree-group', 'data-tree-label', 'data-tree-toggle'],
    };
  }

  // --- structure ---

  private _owns(el: Element): boolean {
    // The parent can be a <form>, whose controls shadow `closest`.
    const parent = el.parentElement;
    return !!parent && call(parent, 'closest', 'a11y-tree') === this;
  }

  private _items(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(ITEM)].filter((el) => this._owns(el));
  }

  private _resolve(item: HTMLElement | string): HTMLElement | null {
    if (typeof item === 'string') return this._items().find((el) => keyOf(el) === item) ?? null;
    return item.matches(ITEM) && this.contains(item) && this._owns(item) ? item : null;
  }

  /** The item `el` sits in (its parent item, for an item), if it's this tree's. */
  private _itemOf(el: Element): HTMLElement | null {
    const item = el.parentElement ? call(el.parentElement, 'closest', ITEM) : null;
    return item instanceof HTMLElement && this.contains(item) && this._owns(item) ? item : null;
  }

  private _parentItem(item: HTMLElement): HTMLElement | null {
    return this._itemOf(item);
  }

  /** The items right under `parent`, in tree order: the first-level items for `null`. */
  private _childrenOf(parent: HTMLElement | null): HTMLElement[] {
    return this._items().filter((el) => this._parentItem(el) === parent);
  }

  private _ancestors(item: HTMLElement): HTMLElement[] {
    const out: HTMLElement[] = [];
    for (let p = this._parentItem(item); p; p = this._parentItem(p)) out.push(p);
    return out;
  }

  /** The first `selector` inside `item` that belongs to it, not to a deeper item. */
  private _part(item: HTMLElement, selector: string): HTMLElement | null {
    for (const el of item.querySelectorAll<HTMLElement>(selector)) {
      if (call(el, 'closest', ITEM) === item && call(el, 'closest', 'a11y-tree') === this) return el;
    }
    return null;
  }

  private _labelOf(item: HTMLElement): HTMLElement | null {
    return this._part(item, '[data-tree-label]');
  }

  /** What the item is called: its label's text, else its own (typeahead, announcements). */
  private _labelText(item: HTMLElement): string | undefined {
    return (this._labelOf(item) ?? item).textContent?.trim();
  }

  private _groupOf(item: HTMLElement): HTMLElement | null {
    for (const el of item.querySelectorAll<HTMLElement>('[data-tree-group]')) {
      if (this._itemOf(el) === item && call(el, 'closest', 'a11y-tree') === this) return el;
    }
    return null;
  }

  // --- state ---

  private _seed(item: HTMLElement): void {
    const key = keyOf(item);
    if (key) {
      if (this._seenKeys.has(key)) return;
      this._seenKeys.add(key);
      if (item.hasAttribute('data-tree-expanded')) this._expandedKeys.add(key);
      if (item.hasAttribute('data-tree-selected')) this._selectedKeys.add(key);
    } else if (!this._seenEls.has(item)) {
      this._seenEls.add(item);
      if (item.hasAttribute('data-tree-expanded')) this._expandedEls.set(item, true);
    }
  }

  private _isExpanded(item: HTMLElement): boolean {
    const key = keyOf(item);
    return key ? this._expandedKeys.has(key) : this._expandedEls.get(item) === true;
  }

  private _storeExpanded(item: HTMLElement, expanded: boolean): void {
    const key = keyOf(item);
    if (key) {
      this._seenKeys.add(key);
      if (expanded) this._expandedKeys.add(key);
      else this._expandedKeys.delete(key);
    } else {
      this._seenEls.add(item);
      this._expandedEls.set(item, expanded);
    }
  }

  private _isParent(item: HTMLElement, childCount: number): boolean {
    return childCount > 0 || item.hasAttribute('data-tree-parent');
  }

  /** `_isParent` for one item, outside a sync (which counts children for every item at once). */
  private _isParentItem(item: HTMLElement): boolean {
    return this._isParent(item, this._hasChildren(item) ? 1 : 0);
  }

  private _hasChildren(item: HTMLElement): boolean {
    const group = this._groupOf(item);
    return !!group && [...group.querySelectorAll<HTMLElement>(ITEM)].some((el) => this._parentItem(el) === item);
  }

  private _isVisible(item: HTMLElement): boolean {
    return this._ancestors(item).every((p) => this._isExpanded(p));
  }

  private _visibleItems(): HTMLElement[] {
    return this._items().filter((el) => this._isVisible(el));
  }

  /**
   * Opens or closes `items` (the parents among them), then reports each change.
   * Closing the parent of the focused item moves focus to that parent.
   */
  private _setExpanded(items: HTMLElement[], expanded: boolean): void {
    const changed = items.filter((item) => {
      this._seed(item);
      return this._isParentItem(item) && this._isExpanded(item) !== expanded;
    });
    if (!changed.length) return;

    if (!expanded) {
      const active = this._activeElement();
      const focused = this._focusTrail[0]?.el;
      // The outermost closed item that holds the focused one takes the focus.
      const holder = focused && [focused, ...this._ancestors(focused)].reverse().find((el) => el !== focused && changed.includes(el));
      if (holder) {
        this._setFocused(holder);
        if (active && focused.contains(active)) holder.focus();
      }
    }

    for (const item of changed) this._storeExpanded(item, expanded);
    this._sync();
    for (const item of changed) {
      this.onToggle?.(item, expanded);
      this.emit<TreeToggleDetail>('a11y-tree-toggle', { item, key: keyOf(item), expanded });
    }
  }

  // --- focus ---

  private _activeElement(): Element | null {
    const root = this.getRootNode();
    return root instanceof ShadowRoot ? root.activeElement : doc.activeElement;
  }

  private _setFocused(item: HTMLElement): void {
    this._focusTrail = [item, ...this._ancestors(item)].map((el) => ({ el, key: keyOf(el) }));
  }

  /**
   * The item that holds the Tab stop: the focused one (or the same key after a
   * re-render), else its nearest ancestor still here; climbed to a visible
   * one. Without any: the selected item when visible, else the first visible one.
   */
  private _resolveFocus(items: HTMLElement[], visible: HTMLElement[]): HTMLElement | undefined {
    const live = new Set(items);
    const byKey = new Map(items.map((el) => [keyOf(el), el] as const));
    byKey.delete('');
    let found: HTMLElement | undefined;
    for (const { el, key } of this._focusTrail) {
      found = live.has(el) ? el : key ? byKey.get(key) : undefined;
      if (found) break;
    }
    while (found && !visible.includes(found)) found = this._parentItem(found) ?? undefined;
    if (found) return found;
    const selected = visible.find((el) => this._isSelected(el));
    return selected ?? visible[0];
  }

  /** Whether focus should follow the Tab stop to `next`: the focused item went away or got hidden. */
  private _shouldRefocus(previous: HTMLElement | undefined): boolean {
    const active = this._activeElement();
    if (previous && active === previous) return true;
    if (!this._hadFocus) return false;
    const pageActive = doc.activeElement;
    return pageActive === null || pageActive === doc.body;
  }

  // --- sync ---

  protected override _sync(): void {
    if (this._syncing) return;
    this._syncing = true;
    try {
      this._syncTree();
    } finally {
      this._syncing = false;
    }
  }

  private _syncTree(): void {
    this._syncSelectionMode();
    const items = this._items();
    const index = this._index(items);
    this._syncRoot(index.siblings.get(null)?.[0] ?? null);

    const visible = items.filter((item) => index.ancestors(item).every((p) => this._isExpanded(p)));
    const previous = this._focusTrail[0]?.el;
    const focus = this._resolveFocus(items, visible);
    if (focus && focus !== previous) this._setFocused(focus);

    for (const item of items) this._syncItem(item, index, item === focus);

    this.wireOnce(this, () => {
      this.listen(this, 'keydown', (e) => this._onKeydown(e as KeyboardEvent));
      this.listen(this, 'click', (e) => this._onClick(e));
      this.listen(this, 'focusin', (e) => this._onFocusin(e as FocusEvent));
      this.listen(this, 'focusout', (e) => this._onFocusout(e as FocusEvent));
    });

    if (focus && focus !== previous && this._shouldRefocus(previous)) focus.focus();
  }

  /** Entering `multiple` keeps the item `selected` had. */
  private _syncSelectionMode(): void {
    const selection = this.selection;
    if (selection === 'multiple' && this._lastSelection !== 'multiple' && this.selected) this._selectedKeys.add(this.selected);
    this._lastSelection = selection;
  }

  /**
   * Each item's parent item and each parent's child items (`null`: the first
   * level), read from the DOM once per sync, rather than once per item and
   * ancestor as `_parentItem` and `_ancestors` would.
   */
  private _index(items: HTMLElement[]): TreeIndex {
    const parents = new Map<HTMLElement, HTMLElement | null>();
    const siblings = new Map<HTMLElement | null, HTMLElement[]>();
    for (const item of items) {
      this._seed(item);
      const parent = this._parentItem(item);
      parents.set(item, parent);
      const list = siblings.get(parent) ?? [];
      list.push(item);
      siblings.set(parent, list);
    }
    const ancestors = (item: HTMLElement): HTMLElement[] => {
      const out: HTMLElement[] = [];
      for (let p = parents.get(item); p; p = parents.get(p) ?? null) out.push(p);
      return out;
    };
    return { parents, siblings, ancestors };
  }

  private _syncItem(item: HTMLElement, index: TreeIndex, tabStop: boolean): void {
    const own = index.siblings.get(index.parents.get(item) ?? null)!;
    const isParent = this._isParent(item, index.siblings.get(item)?.length ?? 0);
    const expanded = isParent && this._isExpanded(item);

    syncClass(item, 'a11y-tree__item', true);
    syncAttr(item, 'role', 'treeitem');
    syncAttr(item, 'aria-level', String(index.ancestors(item).length + 1));
    syncAttr(item, 'aria-setsize', String(own.length));
    syncAttr(item, 'aria-posinset', String(own.indexOf(item) + 1));
    syncAttr(item, 'aria-expanded', isParent ? String(expanded) : null);
    syncAttr(item, 'aria-selected', this.selection !== 'none' && keyOf(item) ? String(this._isSelected(item)) : null);
    syncAttr(item, 'tabindex', tabStop ? '0' : '-1');

    this._syncLabel(item);
    this._syncToggle(item);
    this._syncGroup(item, isParent && !expanded);
  }

  /** Names the item by its label, giving the label an id when it has none. */
  private _syncLabel(item: HTMLElement): void {
    const label = this._labelOf(item);
    if (!label) return;
    if (!label.id) label.id = nextId('a11y-tree-label');
    syncClass(label, 'a11y-tree__label', true);
    syncAttr(item, 'aria-labelledby', label.id);
  }

  /** The chevron is decoration for pointers: hidden from assistive tech and out of the Tab order. */
  private _syncToggle(item: HTMLElement): void {
    const toggle = this._part(item, '[data-tree-toggle]');
    if (!toggle) return;
    syncClass(toggle, 'a11y-tree__toggle', true);
    syncAttr(toggle, 'aria-hidden', 'true');
    if (toggle.matches(FOCUSABLE_TOGGLE)) syncAttr(toggle, 'tabindex', '-1');
    if (toggle instanceof HTMLButtonElement) syncAttr(toggle, 'type', 'button');
  }

  private _syncGroup(item: HTMLElement, hidden: boolean): void {
    const group = this._groupOf(item);
    if (!group) return;
    syncClass(group, 'a11y-tree__group', true);
    syncAttr(group, 'role', 'group');
    syncAttr(group, 'hidden', hidden ? '' : null);
  }

  private _syncRoot(first: HTMLElement | null): void {
    const root = first?.parentElement ?? null;
    if (this._root && this._root !== root) {
      syncClass(this._root, 'a11y-tree__root', false);
      syncAttr(this._root, 'role', null);
      syncAttr(this._root, 'aria-label', null);
      syncAttr(this._root, 'aria-multiselectable', null);
    }
    this._root = root;
    if (!root) return;
    syncClass(root, 'a11y-tree__root', true);
    syncAttr(root, 'role', 'tree');
    syncAttr(root, 'aria-multiselectable', this.selection === 'multiple' ? 'true' : null);
    if (!root.hasAttribute('aria-labelledby')) syncAttr(root, 'aria-label', this.optionalStringAttr('label'));
  }

  // --- events ---

  private _onFocusin(e: FocusEvent): void {
    const target = e.target as HTMLElement;
    if (!target.matches?.(ITEM) || !this._owns(target)) return;
    this._hadFocus = true;
    if (this._focusTrail[0]?.el === target) return;
    this._setFocused(target);
    this._sync();
  }

  private _onFocusout(e: FocusEvent): void {
    const next = e.relatedTarget as Node | null;
    if (next) {
      if (!this.contains(next)) this._hadFocus = false;
      return;
    }
    // Focus went nowhere: the item was removed (keep following it), or the user left.
    const target = e.target as Element;
    queueMicrotask(() => {
      if (target.isConnected && this._activeElement() !== target) this._hadFocus = false;
    });
  }

  private _onClick(e: Event): void {
    const target = e.target as Element | null;
    if (!target?.closest) return;
    const toggle = target.closest('[data-tree-toggle]');
    const label = target.closest('[data-tree-label]');
    const item = (toggle ?? label) ? this._itemOf(toggle ?? label!) : null;
    if (!item || (toggle ? this._part(item, '[data-tree-toggle]') !== toggle : this._labelOf(item) !== label)) return;

    this._setFocused(item);
    if (toggle) {
      this._setExpanded([item], !this._isExpanded(item));
      item.focus();
      return;
    }
    item.focus();
    if (this.selection === 'multiple' && (e as MouseEvent).shiftKey) {
      this._selectRangeTo(item); // a range, without activating its end
      return;
    }
    if (this.selection === 'multiple') this._toggle(item); // a Ctrl/Cmd+click too: the same toggle
    else this._select(item);
    this._activate(item);
  }

  private _activate(item: HTMLElement): void {
    this.onActivate?.(item);
    this.emit<TreeActivateDetail>('a11y-tree-activate', { item, key: keyOf(item) });
  }

  // --- keyboard ---

  private _onKeydown(e: KeyboardEvent): void {
    const item = e.target as HTMLElement;
    if (!item.matches?.(ITEM) || !this._owns(item) || e.altKey) return;
    const multiple = this.selection === 'multiple';
    const selectAll = (e.key === 'a' || e.key === 'A') && !e.shiftKey;
    const toEnd = e.shiftKey && (e.key === 'Home' || e.key === 'End');
    // Ctrl/Cmd combinations are the page's and the browser's, except multiple mode's own.
    if ((e.ctrlKey || e.metaKey) && !(multiple && (selectAll || toEnd))) return;

    const visible = this._visibleItems();
    const index = visible.indexOf(item);
    if (index === -1) return;
    if (multiple && this._onSelectionKey(e, item, visible, index)) return;

    const rtl = getComputedStyle(this).direction === 'rtl';
    const openKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const closeKey = rtl ? 'ArrowRight' : 'ArrowLeft';
    const isParent = this._isParentItem(item);
    let next: HTMLElement | undefined;
    switch (e.key) {
      case 'ArrowDown':
        next = visible[index + 1];
        break;
      case 'ArrowUp':
        next = visible[index - 1];
        break;
      case 'Home':
        next = visible[0];
        break;
      case 'End':
        next = visible[visible.length - 1];
        break;
      case openKey:
        if (isParent && !this._isExpanded(item)) this._setExpanded([item], true);
        else if (isParent) next = this._childrenOf(item)[0];
        break;
      case closeKey:
        if (isParent && this._isExpanded(item)) this._setExpanded([item], false);
        else next = this._parentItem(item) ?? undefined;
        break;
      case '*':
        this._setExpanded(this._childrenOf(this._parentItem(item)), true);
        break;
      case 'Enter':
        this._select(item); // single only: in multiple mode, Enter activates without changing the selection
        this._activate(item);
        break;
      case ' ':
        if (this.selection === 'single') this._select(item);
        else if (this.selection === 'multiple') this._toggle(item);
        else return;
        break;
      default:
        if (e.key.length !== 1) return;
        next = this._typeaheadMatch(e.key, visible, index);
        if (!next) {
          e.preventDefault();
          return;
        }
    }

    e.preventDefault();
    this._moveFocus(item, next);
  }

  /**
   * `selection="multiple"`'s own keys: Ctrl/Cmd+A, Ctrl/Cmd+Shift+Home/End,
   * Shift+Up/Down and Shift+Space. Returns whether it handled the key.
   */
  private _onSelectionKey(e: KeyboardEvent, item: HTMLElement, visible: HTMLElement[], index: number): boolean {
    if (e.ctrlKey || e.metaKey) {
      // Only Ctrl/Cmd+A and Ctrl/Cmd+Shift+Home/End get here: `_onKeydown` leaves the other combinations to the page.
      e.preventDefault();
      if (e.key === 'a' || e.key === 'A') {
        const keyed = visible.filter((el) => keyOf(el));
        if (keyed.length && keyed.every((el) => this._selectedKeys.has(keyOf(el)))) this._clearSelection(item);
        else this._addToSelection(visible, item, true);
        return true;
      }
      const end = e.key === 'Home' ? 0 : visible.length - 1;
      const next = visible[end]!; // not empty: it holds the focused item
      this._addToSelection(visible.slice(Math.min(index, end), Math.max(index, end) + 1), next, true);
      this._moveFocus(item, next);
      return true;
    }
    if (!e.shiftKey) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = visible[index + (e.key === 'ArrowDown' ? 1 : -1)];
      if (!next) return true;
      this._addToSelection([item, next], next, false);
      this._moveFocus(item, next);
      return true;
    }
    if (e.key === ' ') {
      e.preventDefault();
      this._selectRangeTo(item, visible);
      return true;
    }
    return false;
  }

  private _moveFocus(from: HTMLElement, next: HTMLElement | undefined): void {
    if (!next || next === from) return;
    this._setFocused(next);
    this._sync();
    next.focus();
  }

  /** The visible item whose label starts with what was typed: one letter again and again cycles through its matches. */
  private _typeaheadMatch(char: string, visible: HTMLElement[], index: number): HTMLElement | undefined {
    clearTimeout(this._typeaheadTimer);
    this._typeahead += char.toLowerCase();
    this._typeaheadTimer = setTimeout(() => (this._typeahead = ''), TYPEAHEAD_MS);

    const query = this._typeahead;
    const repeated = [...query].every((c) => c === query[0]);
    const search = repeated ? char.toLowerCase() : query;
    // A new letter (or one repeated) looks from the next item; a longer prefix may still match the current one.
    const start = repeated ? index + 1 : index;
    for (let i = 0; i < visible.length; i++) {
      const candidate = visible[(start + i) % visible.length]!;
      const text = this._labelText(candidate)?.toLowerCase() ?? '';
      if (text.startsWith(search)) return candidate;
    }
    return undefined;
  }

  // --- selection ---

  /** Whether the item is selected, in either mode (only items with a key can be). */
  private _isSelected(item: HTMLElement): boolean {
    const key = keyOf(item);
    if (!key) return false;
    if (this.selection === 'single') return key === this.selected;
    return this.selection === 'multiple' && this._selectedKeys.has(key);
  }

  /** A user-driven selection (`selection="single"`, items with a key): reflects it and reports it. */
  private _select(item: HTMLElement): void {
    const key = keyOf(item);
    if (this.selection !== 'single' || !key || key === this.selected) return;
    this.setAttribute('selected', key);
    this._reportChange(item, key);
  }

  /** `selection="multiple"`: adds or removes one item (with a key), which becomes the range anchor. */
  private _toggle(item: HTMLElement): void {
    const key = keyOf(item);
    if (this.selection !== 'multiple' || !key) return;
    const selected = !this._selectedKeys.has(key);
    if (selected) this._selectedKeys.add(key);
    else this._selectedKeys.delete(key);
    this._anchor = key;
    this._sync();
    this._reportChange(item, key);
    // VoiceOver doesn't read a focused tree item's changed aria-selected: say it.
    const name = this._labelText(item) ?? key;
    announce(formatString(getString(selected ? 'treeItemSelected' : 'treeItemDeselected'), { name }));
  }

  /** Shift+Space, Shift+click: adds every visible item from the anchor (else this one) to `item`. */
  private _selectRangeTo(item: HTMLElement, visible = this._visibleItems()): void {
    const anchor = this._anchor ? visible.find((el) => keyOf(el) === this._anchor) : undefined;
    const from = visible.indexOf(anchor ?? item);
    const to = visible.indexOf(item);
    this._addToSelection(visible.slice(Math.min(from, to), Math.max(from, to) + 1), item, true);
  }

  /**
   * Adds the items (those with a key) to the selection and reports it if it changed,
   * announcing the new count for bulk changes (a screen reader reads a single item's own state).
   */
  private _addToSelection(items: HTMLElement[], acted: HTMLElement, bulk: boolean): void {
    const before = this._selectedKeys.size;
    for (const el of items) {
      const key = keyOf(el);
      if (key) this._selectedKeys.add(key);
    }
    if (this._selectedKeys.size === before) return;
    this._sync();
    this._reportChange(acted, keyOf(acted));
    if (bulk) this._announceCount();
  }

  /** Ctrl/Cmd+A when every visible item is selected: unselects every key, hidden ones too, and announces "0 selected". */
  private _clearSelection(acted: HTMLElement): void {
    this._selectedKeys.clear();
    this._anchor = null;
    this._sync();
    this._reportChange(acted, keyOf(acted));
    this._announceCount();
  }

  /** "4 selected": after a change to several items at once, which a screen reader doesn't read by itself. */
  private _announceCount(): void {
    announce(formatString(getString('treeSelectedCount'), { count: String(this._selectedKeys.size) }));
  }

  private _reportChange(item: HTMLElement, key: string): void {
    const selected = this.selectedKeys;
    this.onChange?.(key, selected);
    this.emit<TreeChangeDetail>('a11y-tree-change', { item, key, selected });
  }
}
