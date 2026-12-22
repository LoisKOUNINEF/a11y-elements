import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { announce } from '../../core/announce.js';
import { syncAttr, syncClass, syncIdRef } from '../../core/dom-sync.js';
import { nextId } from '../../core/ids.js';
import { doc } from '../../core/safe-dom.js';
import { formatString, getString, type A11yStrings } from '../../core/strings.js';
import { hideVisually } from '../../core/visually-hidden.js';

export type ReorderMove = 'up' | 'down' | 'first' | 'last';

/** The detail of every `a11y-reorder-*` event. */
export interface ReorderDetail {
  /** The item moved (as rendered when the event fires). */
  item: HTMLElement;
  key: string;
  /** Its index before the gesture, and after this step. */
  from: number;
  to: number;
  /** Every item's key, in the order to render. */
  order: string[];
}

/** The detail of `a11y-reorder-end`: the gesture's final step, and whether the order changed. */
export type ReorderEndDetail = ReorderDetail & { changed: boolean };

const ITEM = '[data-reorder-item]';
const HANDLE = '[data-reorder-handle]';
const MOVE = '[data-reorder-move]';
const MOVE_LABELS: Record<ReorderMove, keyof A11yStrings> = {
  up: 'reorderMoveUp',
  down: 'reorderMoveDown',
  first: 'reorderMoveFirst',
  last: 'reorderMoveLast',
};

/** `keys` with `key` moved to `index` (clamped), as a new array. */
export function moveReorderKey(keys: readonly string[], key: string, index: number): string[] {
  const from = keys.indexOf(key);
  if (from === -1) return [...keys];
  const rest = keys.filter((other) => other !== key);
  const to = Math.max(0, Math.min(index, rest.length));
  return [...rest.slice(0, to), key, ...rest.slice(to)];
}

/**
 * Where a dragged item lands: past every other item whose vertical middle the
 * pointer has crossed. `midpoints` are every item's, the dragged one included.
 */
export function reorderTargetIndex(pointerY: number, midpoints: readonly number[], from: number): number {
  let index = from;
  midpoints.forEach((middle, i) => {
    if (i < from && pointerY < middle) index = Math.min(index, i);
    if (i > from && pointerY > middle) index = Math.max(index, i);
  });
  return index;
}

/** How far the pointer must move before a press on a handle becomes a drag (a shorter one is a click). */
const DRAG_THRESHOLD = 4;

/** A pointer drag: pending until it passes the threshold. */
interface Drag {
  key: string;
  pointerId: number;
  handle: HTMLElement;
  startY: number;
  items: HTMLElement[];
  midpoints: number[];
  from: number;
  to: number;
  height: number;
  started: boolean;
  order: string[];
  /** The element holding the items, and its top when the drag started: how far it moved since is how far the page scrolled. */
  list: Element;
  listTop: number;
  /** The pointer's last `clientY`: a scroll re-lays the items out without a pointer move. */
  lastY: number;
}

const sameOrder = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((key, i) => key === b[i]);

/** A keyboard pick-up in progress: the order before it, and the one shown now. */
interface Grab {
  key: string;
  original: string[];
  order: string[];
  /** The item as last seen, for the event if it disappears. */
  item: HTMLElement;
}

/** An item's own key (`data-reorder-item="key"`). */
export function reorderKeyOf(item: Element): string {
  return item.getAttribute('data-reorder-item') ?? '';
}

/** @deprecated Renamed `reorderKeyOf`; removed in 2.0. */
export const keyOf = reorderKeyOf;
/** @deprecated Renamed `moveReorderKey`; removed in 2.0. */
export const moveKey = moveReorderKey;
/** @deprecated Renamed `reorderTargetIndex`; removed in 2.0. */
export const targetIndex = reorderTargetIndex;

/**
 * Makes a consumer-rendered list reorderable by keyboard, pointer and single
 * clicks, announcing every step. It never changes the DOM order itself: it
 * fires events with the new order, and your code renders it.
 *
 * - Each `[data-reorder-item="key"]` has a `[data-reorder-handle]`: a toggle
 *   button (named "Reorder {name}", described by the instructions). A click,
 *   Space or Enter picks the item up; then ↑/↓/Home/End move it, Space/Enter
 *   or a click drops it, Escape cancels, and leaving drops it where it is.
 * - Optional `[data-reorder-move="up|down|first|last"]` buttons move an item
 *   in one click: the way to reorder without dragging (WCAG 2.5.7) that works
 *   with every pointer and screen reader.
 * - The handle can also be dragged with a mouse, pen or finger.
 *
 * Events, all with `{ item, key, from, to, order }`: `a11y-reorder-start`,
 * `a11y-reorder-move` (each keyboard step), `a11y-reorder-cancel` (render
 * `order` back), `a11y-reorder-change` (the order to keep). Every gesture
 * that fired `a11y-reorder-start` then fires `a11y-reorder-end`, after its
 * change or cancel, with `changed` too: a drop in place included.
 *
 * ```html
 * <a11y-reorder label="Shopping list">
 *   <ul>
 *     <li data-reorder-item="milk"><button data-reorder-handle></button><span data-reorder-label>Milk</span></li>
 *     <li data-reorder-item="eggs"><button data-reorder-handle></button><span data-reorder-label>Eggs</span></li>
 *   </ul>
 * </a11y-reorder>
 * ```
 */
export class ReorderElement extends A11yWrapperElement {
  static get observedAttributes(): string[] {
    return ['label'];
  }

  /** Labels this element wrote, by element: any other `aria-label` is the consumer's, and left alone. */
  private _ownLabels = new WeakMap<Element, string>();
  private _list: HTMLElement | null = null;
  private _instructions: HTMLElement | null = null;
  private _syncing = false;
  /** The keyboard pick-up in progress, or null. */
  private _grab: Grab | null = null;
  /** The pointer drag in progress (or pending, before the threshold), or null. */
  private _drag: Drag | null = null;
  /** Set when a drag ends: the click that follows its release isn't a toggle. */
  private _swallowClick = false;
  private readonly _onWindowBlur = (): void => this._endDrag(false);
  private readonly _onScroll = (): void => {
    if (this._drag?.started) this._layoutDrag(this._drag.lastY);
  };
  /**
   * The control that has focus, by its item's key and its selector, so a
   * consumer re-render that replaces it doesn't lose focus: it's given to the
   * same control of the item with that key.
   */
  private _follow: { key: string; selector: string; el: HTMLElement } | null = null;

  /** The key of the item picked up, or null. */
  protected get _grabKey(): string | null {
    return this._grab?.key ?? null;
  }

  /** Every item's key, in DOM order. */
  get order(): string[] {
    return this._items().map(reorderKeyOf);
  }

  protected override onStringsChange(): void {
    this._sync();
  }

  /** Removed mid-gesture: nothing is left behind (a drag's window listener, its transforms). */
  protected override onDisconnect(): void {
    this._endDrag(false, false); // the element is gone: no end event
    this._grab = null;
    this._follow = null;
  }

  // --- structure ---

  /** This list's items, in DOM order: not those of a nested `<a11y-reorder>`. */
  protected _items(): HTMLElement[] {
    return Array.from(this.querySelectorAll<HTMLElement>(ITEM)).filter((item) => item.closest('a11y-reorder') === this);
  }

  /** The item's own parts matching `selector`: not those of an item nested in it. */
  protected _parts(item: HTMLElement, selector: string): HTMLElement[] {
    return Array.from(item.querySelectorAll<HTMLElement>(selector)).filter((el) => el.closest(ITEM) === item);
  }

  protected _handleOf(item: HTMLElement): HTMLElement | null {
    return this._parts(item, HANDLE)[0] ?? null;
  }

  /** The item's name: its `[data-reorder-label]`'s text, else its whole text. */
  protected _nameOf(item: HTMLElement): string {
    const label = this._parts(item, '[data-reorder-label]')[0] ?? item;
    return (label.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  // --- sync ---

  protected override _sync(): void {
    if (this._syncing) return;
    this._syncing = true;
    try {
      this._syncList();
    } finally {
      this._syncing = false;
    }
  }

  private _syncList(): void {
    const items = this._items();
    this._syncRoot(items[0]?.parentElement ?? null, items);
    const instructions = this._syncInstructions(items.length > 0);
    const last = items.length - 1;

    items.forEach((item, index) => {
      const key = reorderKeyOf(item);
      const name = this._nameOf(item);
      syncClass(item, 'a11y-reorder__item', true);
      syncClass(item, 'a11y-reorder-grabbed', key !== '' && key === this._grabKey);

      const handle = this._handleOf(item);
      if (handle) {
        syncClass(handle, 'a11y-reorder__handle', true);
        if (handle instanceof HTMLButtonElement) syncAttr(handle, 'type', 'button');
        else {
          syncAttr(handle, 'role', 'button');
          syncAttr(handle, 'tabindex', '0');
        }
        syncAttr(handle, 'aria-pressed', String(key !== '' && key === this._grabKey));
        this._label(handle, formatString(getString('reorderItem'), { name }));
        if (instructions) syncIdRef(handle, 'aria-describedby', instructions.id, true);
      }

      for (const button of this._parts(item, MOVE)) {
        const move = button.getAttribute('data-reorder-move') as ReorderMove;
        const labelKey = MOVE_LABELS[move];
        if (!labelKey) continue;
        syncClass(button, 'a11y-reorder__move', true);
        if (button instanceof HTMLButtonElement) syncAttr(button, 'type', 'button');
        this._label(button, formatString(getString(labelKey), { name }));
        const atEnd = move === 'up' || move === 'first' ? index === 0 : index === last;
        syncAttr(button, 'aria-disabled', atEnd ? 'true' : null);
      }
    });

    if (this._grab && !items.some((item) => reorderKeyOf(item) === this._grab!.key)) this._endRemovedGrab();
    this.wireOnce(this, () => this._wire());
    this._refocus();
  }

  protected _wire(): void {
    this.listen(this, 'click', (e) => this._onClick(e as MouseEvent));
    this.listen(this, 'keydown', (e) => this._onKeydown(e as KeyboardEvent));
    this.listen(this, 'focusin', (e) => this._onFocusin(e as FocusEvent));
    this.listen(this, 'pointerdown', (e) => this._onPointerdown(e as PointerEvent));
    this.listen(this, 'pointermove', (e) => this._onPointermove(e as PointerEvent));
    this.listen(this, 'pointerup', (e) => this._onPointerup(e as PointerEvent));
    this.listen(this, 'pointercancel', () => this._endDrag(false));
    // Capture lost without a pointerup (a context menu, an OS gesture): the drag would never end.
    this.listen(this, 'lostpointercapture', () => this._endDrag(false));
    // Escape cancels a drag wherever focus is (a mouse press needn't focus the handle).
    this.listen(
      doc,
      'keydown',
      (e) => {
        if (this._drag?.started && (e as KeyboardEvent).key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this._endDrag(false);
        }
      },
      true,
    );
    // A press anywhere else is the user moving on: focus is no longer followed.
    this.listen(doc, 'pointerdown', (e) => {
      if (this._follow && !this._follow.el.contains(e.target as Node)) this._follow = null;
    }, true);
    this.listen(this, 'focusout', (e) => this._onFocusout(e as FocusEvent));
  }

  // --- interaction ---

  /** The item owning `target` through one of `selector` (a handle, a move button), if it's this list's. */
  private _itemFrom(target: EventTarget | null, selector: string): { item: HTMLElement; control: HTMLElement } | null {
    const control = (target as Element | null)?.closest?.<HTMLElement>(selector);
    const item = control?.closest<HTMLElement>(ITEM);
    if (!control || !item || item.closest('a11y-reorder') !== this || !reorderKeyOf(item)) return null;
    return { item, control };
  }

  private _itemByKey(key: string): HTMLElement | null {
    return this._items().find((item) => reorderKeyOf(item) === key) ?? null;
  }

  private _onClick(e: MouseEvent): void {
    const handle = this._itemFrom(e.target, HANDLE);
    if (handle && this._swallowClick) {
      this._swallowClick = false;
      return;
    }
    if (handle) {
      this._toggle(reorderKeyOf(handle.item));
      return;
    }
    const button = this._itemFrom(e.target, MOVE);
    if (button) this._moveByButton(button.item, button.control);
  }

  /** A move button: one complete move, focus kept on the same button (or the opposite one at an end). */
  private _moveByButton(item: HTMLElement, button: HTMLElement): void {
    if (button.getAttribute('aria-disabled') === 'true') return;
    const move = button.getAttribute('data-reorder-move') as ReorderMove;
    const key = reorderKeyOf(item);
    const order = this.order;
    const from = order.indexOf(key);
    const targets: Record<ReorderMove, number> = { up: from - 1, down: from + 1, first: 0, last: order.length - 1 };
    if (targets[move] === undefined) return;
    const next = moveReorderKey(order, key, targets[move]);
    if (sameOrder(next, order)) return;
    if (this._grab) this._drop();
    const to = next.indexOf(key);
    const atEnd = move === 'up' || move === 'first' ? to === 0 : to === next.length - 1;
    const opposite: Record<ReorderMove, ReorderMove> = { up: 'down', down: 'up', first: 'last', last: 'first' };
    const focusMove = atEnd ? opposite[move] : move;
    const focusTarget = this._parts(item, `[data-reorder-move="${focusMove}"]`)[0] ?? button;
    this._follow = { key, selector: this._selectorOf(focusTarget), el: focusTarget };
    if (focusTarget !== button) focusTarget.focus();
    this.emit<ReorderDetail>('a11y-reorder-change', { item, key, from, to, order: next });
    this._say('reorderMoved', key, next);
  }

  private _onKeydown(e: KeyboardEvent): void {
    const found = this._itemFrom(e.target, HANDLE);
    if (!found) return;
    const key = reorderKeyOf(found.item);
    // A <button> turns Space/Enter into a click itself; any other handle needs it done here.
    if ((e.key === ' ' || e.key === 'Enter') && !(found.control instanceof HTMLButtonElement)) {
      e.preventDefault();
      this._toggle(key);
      return;
    }
    const grab = this._grab;
    if (!grab || grab.key !== key) return;
    const index = grab.order.indexOf(key);
    const targets: Record<string, number> = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: grab.order.length - 1 };
    const target = targets[e.key];
    if (target !== undefined) {
      e.preventDefault();
      this._moveTo(grab, target);
    } else if (e.key === 'Escape') {
      // Handled: a modal around the list mustn't close too.
      e.preventDefault();
      e.stopPropagation();
      this._cancel();
    }
  }

  /** The selector that finds `control` again in a re-rendered item: the handle, or the same move button. */
  private _selectorOf(control: HTMLElement): string {
    const move = control.getAttribute('data-reorder-move');
    return move ? `[data-reorder-move="${move}"]` : HANDLE;
  }

  private _onFocusin(e: FocusEvent): void {
    const found = this._itemFrom(e.target, HANDLE) ?? this._itemFrom(e.target, MOVE);
    this._follow = found ? { key: reorderKeyOf(found.item), selector: this._selectorOf(found.control), el: found.control } : null;
  }

  /**
   * Leaving the handle (Tab, a click elsewhere) drops the item where it is.
   * Focus going nowhere is a switch to another window (the handle keeps
   * focus), a press on something that takes no focus (which stopped the
   * following, see the pointerdown listener), or else the consumer
   * re-rendering the control (replaced or moved): focus follows it.
   */
  private _onFocusout(e: FocusEvent): void {
    const target = e.target as HTMLElement;
    const found = this._itemFrom(target, HANDLE) ?? this._itemFrom(target, MOVE);
    if (!found) return;
    const isGrabbed = reorderKeyOf(found.item) === this._grab?.key && found.control.matches(HANDLE);
    if (e.relatedTarget) {
      // Followed before the drop: its event may make the consumer re-render the control that's
      // about to get focus, which then never does (no focusin), and focus must find it again.
      const next = this._itemFrom(e.relatedTarget, HANDLE) ?? this._itemFrom(e.relatedTarget, MOVE);
      this._follow = next ? { key: reorderKeyOf(next.item), selector: this._selectorOf(next.control), el: next.control } : null;
      if (isGrabbed) this._drop();
      return;
    }
    queueMicrotask(() => {
      if (doc.activeElement === target) return; // a switch to another window: it keeps focus
      if (this._follow) {
        this._refocus(); // a re-render replaced or moved it
        return;
      }
      if (isGrabbed && this._grab) this._drop(); // a press elsewhere stopped the following
    });
  }

  /**
   * Gives focus back to the followed control when a re-render lost it: the
   * control was replaced, or moved (keyed frameworks move nodes, which drops
   * their focus). The user leaving stops the following first: focus going to
   * something else, or a press elsewhere.
   */
  private _refocus(): void {
    const follow = this._follow;
    if (!follow) return;
    const active = doc.activeElement;
    if (active && active !== doc.body && active.isConnected) return;
    const item = this._itemByKey(follow.key);
    const control = item ? this._parts(item, follow.selector)[0] : undefined;
    if (control) {
      follow.el = control;
      control.focus();
    } else this._follow = null;
  }

  // --- pointer drag ---

  private _onPointerdown(e: PointerEvent): void {
    const found = this._itemFrom(e.target, HANDLE);
    if (!found || this._grab || this._drag || !e.isPrimary || e.button > 0) return;
    const items = this._items();
    const from = items.indexOf(found.item);
    const rects = items.map((item) => item.getBoundingClientRect());
    const rect = rects[from];
    const list = found.item.parentElement ?? this;
    if (!rect) return;
    try {
      found.control.setPointerCapture?.(e.pointerId); // moves keep reaching the handle outside it
    } catch {
      // not an active pointer (a synthetic event): moves over the list still work
    }
    this._swallowClick = false;
    this._drag = {
      key: reorderKeyOf(found.item),
      pointerId: e.pointerId,
      handle: found.control,
      startY: e.clientY,
      items,
      midpoints: rects.map((r) => r.top + r.height / 2),
      from,
      to: from,
      height: rect.height,
      started: false,
      order: items.map(reorderKeyOf),
      list,
      listTop: list.getBoundingClientRect().top,
      lastY: e.clientY,
    };
  }

  private _onPointermove(e: PointerEvent): void {
    const drag = this._drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.lastY = e.clientY;
    if (!drag.started) {
      if (Math.abs(e.clientY - drag.startY) < DRAG_THRESHOLD) return;
      drag.started = true;
      syncClass(drag.items[drag.from]!, 'a11y-reorder-dragging', true);
      window.addEventListener('blur', this._onWindowBlur);
      // Capture: a scroll of any scrolling ancestor, not only the page's.
      doc.addEventListener('scroll', this._onScroll, { capture: true, passive: true });
      this.emit<ReorderDetail>('a11y-reorder-start', { item: drag.items[drag.from]!, key: drag.key, from: drag.from, to: drag.from, order: [...drag.order] });
    }
    this._layoutDrag(e.clientY);
  }

  /**
   * Moves the dragged item under the pointer and makes room where it would land. Positions were
   * measured when the drag started: the pointer is taken back to those coordinates by how far the
   * list moved since (a scroll of the page or of a container).
   */
  private _layoutDrag(clientY: number): void {
    const drag = this._drag!;
    const y = clientY - (drag.list.getBoundingClientRect().top - drag.listTop);
    const dy = y - drag.startY;
    drag.to = reorderTargetIndex(y, drag.midpoints, drag.from);
    drag.items.forEach((item, i) => {
      if (i === drag.from) {
        item.style.transform = `translateY(${dy}px)`;
        return;
      }
      // The items the dragged one passed make room for it; the others stay.
      const shift =
        drag.from < drag.to && i > drag.from && i <= drag.to
          ? -drag.height
          : drag.from > drag.to && i < drag.from && i >= drag.to
            ? drag.height
            : 0;
      item.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }

  private _onPointerup(e: PointerEvent): void {
    const drag = this._drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.started) {
      this._drag = null; // a click: it toggles
      return;
    }
    this._endDrag(true);
  }

  /**
   * Ends the drag in progress: kept (released) or cancelled. A pending one just goes.
   * `end`: whether a started one fires `a11y-reorder-end` (not once the element is gone).
   */
  private _endDrag(keep: boolean, end = true): void {
    const drag = this._drag;
    if (!drag) return;
    this._drag = null;
    if (!drag.started) return;
    window.removeEventListener('blur', this._onWindowBlur);
    doc.removeEventListener('scroll', this._onScroll, { capture: true });
    for (const item of drag.items) item.style.transform = '';
    syncClass(drag.items[drag.from]!, 'a11y-reorder-dragging', false);
    // The release's click lands on the handle: not a toggle. Reset after it, in case it doesn't come.
    this._swallowClick = true;
    setTimeout(() => (this._swallowClick = false), 0);
    const item = drag.items[drag.from]!;
    if (keep && drag.to !== drag.from) {
      const order = moveReorderKey(drag.order, drag.key, drag.to);
      this.emit<ReorderDetail>('a11y-reorder-change', { item, key: drag.key, from: drag.from, to: drag.to, order });
      if (end) this._end({ item, key: drag.key, from: drag.from, to: drag.to, order: [...order] }, true);
      this._say('reorderMoved', drag.key, order);
    } else {
      this.emit<ReorderDetail>('a11y-reorder-cancel', { item, key: drag.key, from: drag.from, to: drag.from, order: [...drag.order] });
      if (end) this._end({ item, key: drag.key, from: drag.from, to: drag.from, order: [...drag.order] }, false);
    }
  }

  /** The picked-up item is gone (deleted, or filtered out): the gesture ends. */
  private _endRemovedGrab(): void {
    const grab = this._grab!;
    this._grab = null;
    const index = grab.original.indexOf(grab.key);
    this.emit<ReorderDetail>('a11y-reorder-cancel', { item: grab.item, key: grab.key, from: index, to: index, order: [...grab.original] });
    this._end({ item: grab.item, key: grab.key, from: index, to: index, order: [...grab.original] }, false);
  }

  /** Every gesture that fired `a11y-reorder-start` ends with this, after its change or cancel event. */
  private _end(detail: ReorderDetail, changed: boolean): void {
    this.emit<ReorderEndDetail>('a11y-reorder-end', { ...detail, changed });
  }

  private _toggle(key: string): void {
    if (this._grab) this._drop();
    else this._pickUp(key);
  }

  private _detail(key: string, from: number, order: string[]): ReorderDetail {
    return { item: this._itemByKey(key)!, key, from, to: order.indexOf(key), order: [...order] };
  }

  private _say(stringKey: keyof A11yStrings, key: string, order: readonly string[]): void {
    const item = this._itemByKey(key);
    announce(
      formatString(getString(stringKey), {
        name: item ? this._nameOf(item) : key,
        position: String(order.indexOf(key) + 1),
        count: String(order.length),
      }),
    );
  }

  private _pickUp(key: string): void {
    const order = this.order;
    if (!order.includes(key)) return;
    this._grab = { key, original: order, order, item: this._itemByKey(key)! };
    this._sync();
    this.emit<ReorderDetail>('a11y-reorder-start', this._detail(key, order.indexOf(key), order));
    this._say('reorderPickedUp', key, order);
  }

  private _moveTo(grab: Grab, index: number): void {
    const order = moveReorderKey(grab.order, grab.key, index);
    if (sameOrder(order, grab.order)) return;
    grab.order = order;
    grab.item = this._itemByKey(grab.key) ?? grab.item;
    this.emit<ReorderDetail>('a11y-reorder-move', this._detail(grab.key, grab.original.indexOf(grab.key), order));
    this._say('reorderMovedTo', grab.key, order);
  }

  private _drop(): void {
    const grab = this._grab;
    if (!grab) return;
    this._grab = null;
    this._sync();
    const { key, original, order } = grab;
    const changed = !sameOrder(order, original);
    if (changed) this.emit<ReorderDetail>('a11y-reorder-change', this._detail(key, original.indexOf(key), order));
    this._end(this._detail(key, original.indexOf(key), order), changed);
    this._say('reorderDropped', key, order);
  }

  private _cancel(): void {
    const grab = this._grab;
    if (!grab) return;
    this._grab = null;
    this._sync();
    const { key, original } = grab;
    this.emit<ReorderDetail>('a11y-reorder-cancel', this._detail(key, original.indexOf(key), original));
    this._end(this._detail(key, original.indexOf(key), original), false);
    this._say('reorderCancelled', key, original);
  }

  private _syncRoot(root: HTMLElement | null, items: HTMLElement[]): void {
    const previous = this._list;
    if (previous && previous !== root) {
      syncClass(previous, 'a11y-reorder__list', false);
      if (previous.getAttribute('aria-label') === this._ownLabels.get(previous)) syncAttr(previous, 'aria-label', null);
    }
    this._list = root;
    if (!root) return;
    syncClass(root, 'a11y-reorder__list', true);
    const native = root.localName === 'ul' || root.localName === 'ol';
    if (!native && !root.hasAttribute('role')) syncAttr(root, 'role', 'list');
    if (root.getAttribute('role') === 'list') {
      for (const item of items) if (item.localName !== 'li' && !item.hasAttribute('role')) syncAttr(item, 'role', 'listitem');
    }
    const label = this.optionalStringAttr('label');
    if (label) this._label(root, label);
    else if (root.getAttribute('aria-label') === this._ownLabels.get(root)) syncAttr(root, 'aria-label', null);
  }

  /** One visually hidden instructions element per list, at its end, while it has items. */
  private _syncInstructions(needed: boolean): HTMLElement | null {
    if (!needed) {
      this._instructions?.remove();
      this._instructions = null;
      return null;
    }
    let el = this._instructions;
    if (!el?.isConnected || el.parentNode !== this) {
      el = doc.createElement('div');
      el.id = nextId('a11y-reorder-help');
      el.className = 'a11y-reorder__instructions';
      hideVisually(el);
      this.append(el);
      this._instructions = el;
    }
    const text = getString('reorderInstructions');
    if (el.textContent !== text) el.textContent = text;
    return el;
  }

  /** Sets `aria-label` to `text`, unless the consumer named the element themselves. */
  private _label(el: HTMLElement, text: string): void {
    const own = this._ownLabels.get(el);
    const current = el.getAttribute('aria-label');
    if (el.hasAttribute('aria-labelledby') || (current !== null && current !== own)) return;
    this._ownLabels.set(el, text);
    syncAttr(el, 'aria-label', text);
  }
}
