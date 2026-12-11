import { call, doc, prop } from './safe-dom.js';

type KeyboardEventHandler = (event: KeyboardEvent) => void;

/** Everything that can be a Tab stop; `isTabbable()` then drops what's hidden or has a negative `tabindex`. */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'details > summary:first-of-type',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]',
].join(', ');

export interface IFocusTrapOptions {
  /** Whether Escape calls `onDeactivate`; a function is asked on each press. Default `true`. */
  escapeDeactivates?: boolean | (() => boolean);
  returnFocusOnDeactivate?: boolean;
  onDeactivate?: () => void;
  /**
   * An element (or selector resolving to one) to mark `inert` while the trap
   * is active, so assistive tech can't reach content behind the trap.
   * Defaults to `null` (no side effect) — the old implementation hardcoded
   * `document.querySelector('#app')`, which assumed every consumer had a
   * single a11y-shell element with that exact id. A library meant to be
   * dropped into arbitrary HTML can't assume that, so this is opt-in.
   */
  inertTarget?: HTMLElement | string | null;
  /**
   * Where focus goes on `activate()`, instead of the first focusable element:
   * an element, or a function returning one (called on activation). Ignored
   * when it's outside the container or can't take focus.
   */
  initialFocus?: HTMLElement | (() => HTMLElement | null) | null;
  /**
   * On `activate()`, focus the container itself, and move focus to the
   * initial element only on `focusInitial()`. For dialogs that are inserted
   * and faded in: VoiceOver misses a focus given on the same tick a dialog
   * is inserted (still transparent), and then reads nothing in the dialog.
   */
  deferInitialFocus?: boolean;
  /**
   * Where focus goes on deactivation when the element it would return to has
   * left the document (e.g. a list item deleted from the dialog it opened):
   * called then, and ignored when it returns nothing. Without it, focus is
   * lost to `<body>`.
   */
  fallbackFocus?: () => HTMLElement | null;
}

export interface IFocusTrapHelperParams {
  container: HTMLElement;
  options?: IFocusTrapOptions;
}

/**
 * Whether a selector-matched element can actually take focus right now:
 * not inside a `hidden`/`inert` subtree, and (where the browser supports
 * `checkVisibility()`) actually rendered — `display: none`, `visibility:
 * hidden` or a collapsed `<details>` would otherwise become a Tab stop
 * that silently swallows the key press.
 */
function isTabbable(el: HTMLElement): boolean {
  // A negative tabindex takes even a native control out of the Tab order.
  // Read through `call()`/`prop()`: `el` can be a <form> (e.g. in `raw()` content) whose controls shadow these.
  if (Number(call(el, 'getAttribute', 'tabindex')) < 0) return false;
  if (call(el, 'closest', '[hidden], [inert]')) return false;
  if (typeof prop(el, 'checkVisibility') === 'function') return call(el, 'checkVisibility', { visibilityProperty: true });
  return true;
}

/**
 * Every selector-matched element under `root` in tree order, including those
 * inside open shadow roots (at their host's position) — a trap that drives
 * every Tab press itself would otherwise skip a third-party web component's
 * own controls. Closed shadow roots can't be seen into.
 */
function queryFocusable(root: ParentNode): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const el of Array.from(call(root, 'querySelectorAll', '*') as NodeListOf<HTMLElement>)) {
    if (call(el, 'matches', FOCUSABLE_SELECTOR)) found.push(el);
    const shadow = prop(el, 'shadowRoot');
    if (shadow) found.push(...queryFocusable(shadow));
  }
  return found;
}

/** The focused element itself, not the shadow host `document.activeElement` stops at. */
function deepActiveElement(): HTMLElement | null {
  let active = doc.activeElement;
  while (active) {
    const inner = prop(active, 'shadowRoot')?.activeElement;
    if (!inner) break;
    active = inner;
  }
  return active as HTMLElement | null;
}

function isNamedRadio(el: Element | null): el is HTMLInputElement {
  return el instanceof HTMLInputElement && el.type === 'radio' && el.name !== '';
}

/**
 * Native Tab treats radios sharing a `name` (in the same form) as a single stop:
 * the checked one, else the first one. Arrow keys move inside the group. Without
 * this, a trap would stop on every radio of a group (e.g. 48 in a theme list).
 * `elements` are already tabbable, so a disabled or hidden radio is never a stop.
 */
function collapseRadioGroups(elements: HTMLElement[]): HTMLElement[] {
  const stops = new Map<HTMLFormElement | null, Map<string, HTMLInputElement>>();
  for (const el of elements) {
    if (!isNamedRadio(el)) continue;
    let byName = stops.get(el.form);
    if (!byName) stops.set(el.form, (byName = new Map()));
    const stop = byName.get(el.name);
    if (!stop || (el.checked && !stop.checked)) byName.set(el.name, el);
  }
  return elements.filter((el) => !isNamedRadio(el) || stops.get(el.form)?.get(el.name) === el);
}

interface PointerState {
  /** The focusable element (or its closest focusable ancestor) the pointer last pressed. */
  lastPressed: HTMLElement | null;
  /** When it was pressed (`Date.now()`); missing in a state an older bundle created. */
  pressedAt?: number;
  listening: boolean;
  /** Whether the `focusin` listener that forgets the press is installed (newer bundles only). */
  forgetting?: boolean;
}

/** How long a press stays a return target: an overlay opened later (a timer, a slow request) didn't come from it. */
export const PRESS_MEMORY_MS = 5000;

/**
 * Safari (and Firefox on macOS) don't focus a button or link on click, so an
 * overlay opened from a click sees `document.activeElement === <body>` and
 * would have nowhere to return focus. One capture-phase `pointerdown`
 * listener, shared page-wide like the trap stack below, remembers the
 * focusable element that was pressed instead.
 *
 * The press is forgotten once focus moves anywhere (that focus is newer), and
 * after `PRESS_MEMORY_MS`: a dialog a timer opens minutes later must not send
 * focus (and the scroll position) back to a button clicked long before.
 */
const POINTER_KEY = Symbol.for('a11y-elements/last-pressed');
const pointerStore = globalThis as unknown as Record<symbol, PointerState | undefined>;
const pointerState: PointerState = (pointerStore[POINTER_KEY] ??= { lastPressed: null, listening: false });
if (!pointerState.listening && typeof document !== 'undefined') {
  pointerState.listening = true;
  doc.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      pointerState.lastPressed = target ? (call(target, 'closest', FOCUSABLE_SELECTOR) as HTMLElement | null) : null;
      pointerState.pressedAt = Date.now();
    },
    true,
  );
}
if (!pointerState.forgetting && typeof document !== 'undefined') {
  pointerState.forgetting = true;
  doc.addEventListener(
    'focusin',
    () => {
      pointerState.lastPressed = null;
    },
    true,
  );
}

/**
 * Where focus should go back to when an overlay that's opening now closes:
 * the focused element, or — when that's just `<body>` because the browser
 * didn't focus a clicked trigger — the element that was last pressed.
 */
export function focusReturnTarget(): HTMLElement | null {
  const active = doc.activeElement as HTMLElement | null;
  if (active && active !== doc.body && active !== doc.documentElement) return active;
  const pressed = pointerState.lastPressed;
  const { pressedAt } = pointerState;
  // No `pressedAt`: an older bundle's listener recorded the press, without a time.
  const recent = pressedAt === undefined || Date.now() - pressedAt < PRESS_MEMORY_MS;
  return pressed?.isConnected && recent ? pressed : active;
}

/**
 * Points every active trap that would return focus into `container` (which is
 * closing) at `target` instead. E.g. a modal opened from a menu item would
 * otherwise give focus back to that item, hidden by then, and lose it to
 * `<body>`; the menu hands over its own trigger.
 */
export function retargetFocusReturn(container: Element, target: HTMLElement): void {
  // `?.`: the stack is shared page-wide, and a trap from an older bundle may lack the method.
  for (const trap of activeTraps) trap._retargetReturnFrom?.(container, target);
}

/**
 * Moves focus in response to a key press, asking for a visible focus ring.
 * WebKit copies `:focus-visible` from the previously focused element for
 * script-driven focus, and a `preventDefault()`ed key press doesn't turn it
 * on — so in an overlay opened by a mouse click, every Tab/Arrow press would
 * move focus without ever showing where it went.
 */
export function focusFromKeyboard(el: HTMLElement): void {
  call(el, 'focus', { focusVisible: true } as FocusOptions); // TS 5.9's lib.dom lacks `focusVisible`
}

/**
 * Page-wide stack of active traps, on `globalThis` for the same reason as
 * `overlay-registry.ts`' state: each standalone browser bundle inlines its
 * own copy of this module. Only the top trap handles keys, so stacked
 * overlays (a modal opened from a modal) don't both react to one Escape.
 */
const STACK_KEY = Symbol.for('a11y-elements/focus-trap-stack');
const stackStore = globalThis as unknown as Record<symbol, FocusTrapHelper[] | undefined>;
const activeTraps: FocusTrapHelper[] = (stackStore[STACK_KEY] ??= []);

export class FocusTrapHelper {
  private _container: HTMLElement;
  private _previousActiveElement: HTMLElement | null = null;
  private _focusableElements: HTMLElement[] | null = null;
  private _firstFocusableElement: HTMLElement | null = null;
  private _boundKeyDown: KeyboardEventHandler;
  private _options: IFocusTrapOptions;
  private _inertTarget: HTMLElement | null = null;
  /** Whether the inert target was already inert before activation: then it stays so. */
  private _inertTargetWasInert = false;
  private _isActive = false;
  private _initialFocusPending = false;

  constructor({ container, options = {} }: IFocusTrapHelperParams) {
    this._container = container;
    this._options = {
      escapeDeactivates: options.escapeDeactivates ?? true,
      returnFocusOnDeactivate: options.returnFocusOnDeactivate ?? true,
      onDeactivate: options.onDeactivate,
      inertTarget: options.inertTarget ?? null,
      initialFocus: options.initialFocus ?? null,
      deferInitialFocus: options.deferInitialFocus ?? false,
      fallbackFocus: options.fallbackFocus,
    };
    this._boundKeyDown = this._handleKeyDown.bind(this);
  }

  private _getFocusableElements(): HTMLElement[] {
    return collapseRadioGroups(
      queryFocusable(this._container).filter(isTabbable),
    );
  }

  private _resolveInertTarget(): HTMLElement | null {
    const target = this._options.inertTarget;
    if (!target) return null;
    return typeof target === 'string' ? doc.querySelector<HTMLElement>(target) : target;
  }

  private _resolveInitialFocus(): HTMLElement | null {
    const option = this._options.initialFocus;
    const el = typeof option === 'function' ? option() : option;
    if (!el || !call(this._container, 'contains', el)) return null;
    return call(el, 'matches', FOCUSABLE_SELECTOR) && isTabbable(el) ? el : null;
  }

  public activate(): void {
    if (this._isActive) return;

    this._previousActiveElement = focusReturnTarget();
    // On the stack before focus moves: moving it can close whatever had it (a menu losing focus),
    // and that close may retarget where this trap returns focus (see `retargetFocusReturn()`).
    activeTraps.push(this);
    this._focusableElements = this._getFocusableElements();

    if (this._focusableElements.length > 0 && this._options.deferInitialFocus) {
      this._firstFocusableElement = this._focusableElements[0] ?? null;
      call(this._container, 'setAttribute', 'tabindex', '-1');
      call(this._container, 'focus');
      this._initialFocusPending = true;
    } else if (this._focusableElements.length > 0) {
      this._firstFocusableElement = this._focusableElements[0] ?? null;
      const first = this._resolveInitialFocus() ?? this._firstFocusableElement;
      if (first) call(first, 'focus');
    } else {
      call(this._container, 'setAttribute', 'tabindex', '-1');
      call(this._container, 'focus');
      this._firstFocusableElement = this._container;
    }

    // On `document`, not the container: clicking non-focusable content inside
    // the trap (text, padding) moves focus to <body>, and a container
    // listener would then never see Escape/Tab again.
    doc.addEventListener('keydown', this._boundKeyDown);

    this._inertTarget = this._resolveInertTarget();
    if (this._inertTarget) {
      this._inertTargetWasInert = this._inertTarget.inert;
      this._inertTarget.inert = true;
    }

    this._isActive = true;
  }

  /**
   * With `deferInitialFocus`: moves focus from the container to the initial
   * element (or the first focusable one). Does nothing once done, or if focus
   * already moved elsewhere meanwhile (the user clicked or tabbed).
   */
  public focusInitial(): void {
    if (!this._isActive || !this._initialFocusPending) return;
    this._initialFocusPending = false;
    if (deepActiveElement() !== this._container) return;
    this.updateFocusableElements();
    const target = this._resolveInitialFocus() ?? this._focusableElements?.[0];
    if (target) call(target, 'focus');
  }

  /** `returnFocus: false` skips giving focus back, e.g. when the user already moved it elsewhere. */
  public deactivate({ returnFocus = true }: { returnFocus?: boolean } = {}): void {
    if (!this._isActive) return;

    doc.removeEventListener('keydown', this._boundKeyDown);
    this._initialFocusPending = false;
    const index = activeTraps.indexOf(this);
    const wasTop = index === activeTraps.length - 1;
    if (index !== -1) activeTraps.splice(index, 1);

    if (this._inertTarget && !this._inertTargetWasInert) this._inertTarget.inert = false;
    this._inertTarget = null;

    if (call(this._container, 'getAttribute', 'tabindex') === '-1') {
      call(this._container, 'removeAttribute', 'tabindex');
    }

    if (!wasTop && index !== -1) {
      // A trap above this one is still active (e.g. modal A closed while modal B, opened from it,
      // stays open): focus must not leave B. Where B would return to probably lives in this
      // container and is about to go, so B returns to where this trap would have instead.
      const above = activeTraps[index];
      const aboveTarget = above?._previousActiveElement;
      if (above && (!aboveTarget || call(this._container, 'contains', aboveTarget))) above._previousActiveElement = this._previousActiveElement;
    } else if (returnFocus && this._options.returnFocusOnDeactivate) {
      const target = this._returnTarget();
      if (target) call(target, 'focus');
    }

    this._focusableElements = null;
    this._firstFocusableElement = null;
    this._previousActiveElement = null;

    this._isActive = false;
  }

  /** The element focus returns to: the one focused before, else (once it's gone) the fallback. */
  private _returnTarget(): HTMLElement | null {
    const previous = this._previousActiveElement;
    if (previous && !prop(previous, 'isConnected')) return this._options.fallbackFocus?.() ?? null;
    return previous && prop(previous, 'focus') ? previous : null;
  }

  private _escapeDeactivates(): boolean {
    const option = this._options.escapeDeactivates;
    return typeof option === 'function' ? option() : option !== false;
  }

  /** @internal — see `retargetFocusReturn()`. */
  public _retargetReturnFrom(container: Element, target: HTMLElement): void {
    if (this._previousActiveElement && call(container, 'contains', this._previousActiveElement)) this._previousActiveElement = target;
  }

  public getIsActive(): boolean {
    return this._isActive;
  }

  public updateFocusableElements(): void {
    if (!this._isActive) return;

    this._focusableElements = this._getFocusableElements();

    if (this._focusableElements.length > 0) {
      this._firstFocusableElement = this._focusableElements[0] ?? null;
    }
  }

  /**
   * Whether this trap should handle `event`: it must be the topmost trap, and
   * the key press must come from inside it — or from <body>/<html>, where
   * focus lands after a click on non-focusable content inside the trap. A key
   * press from elsewhere (e.g. a non-trapping dropdown opened above a modal)
   * is left alone.
   */
  private _ownsEvent(event: KeyboardEvent): boolean {
    if (activeTraps[activeTraps.length - 1] !== this) return false;
    const target = event.target as Node | null;
    return (
      !target ||
      target === document ||
      target === doc.body ||
      target === doc.documentElement ||
      call(this._container, 'contains', target)
    );
  }

  private _handleKeyDown(event: KeyboardEvent): void {
    if (!this._ownsEvent(event)) return;
    switch (event.key) {
      case 'Tab':
        this._handleTabKey(event);
        break;
      case 'Escape':
        // Already handled — by an overlay above this one, or a widget inside it (e.g. a combobox closing its list).
        if (!event.defaultPrevented && this._escapeDeactivates()) {
          event.preventDefault();
          this._options.onDeactivate?.();
        }
        break;
    }
  }

  /**
   * Drives every Tab/Shift+Tab press manually instead of only intercepting
   * at the first/last boundary and otherwise trusting the browser's native
   * tab order to match `_focusableElements`' DOM order. Safari on macOS, by
   * default, excludes buttons/links from the native Tab order entirely (only
   * text inputs get native tab stops) — so a boundary-only trap can let
   * focus silently escape once native Tab skips past what this class thinks
   * is the last focusable element. Owning every Tab press removes that
   * dependency on any browser's native tab-stop behavior altogether.
   */
  private _handleTabKey(event: KeyboardEvent): void {
    // Re-queried on every press, so content added/removed/shown/hidden
    // inside the trap after activation is always reachable (and nothing
    // stale is).
    this.updateFocusableElements();
    if (!this._focusableElements || this._focusableElements.length === 0) {
      event.preventDefault(); // nothing to move to — keep focus on the container rather than letting it escape
      return;
    }

    event.preventDefault();

    const elements = this._focusableElements;
    const active = deepActiveElement();
    let currentIndex = active ? elements.indexOf(active) : -1;
    // A focused radio that isn't its group's stop (e.g. focused from script) stands for its group
    if (currentIndex === -1 && isNamedRadio(active)) {
      currentIndex = elements.findIndex((el) => isNamedRadio(el) && el.name === active.name && el.form === active.form);
    }

    const nextIndex = event.shiftKey
      ? currentIndex <= 0
        ? elements.length - 1
        : currentIndex - 1
      : currentIndex === -1 || currentIndex === elements.length - 1
        ? 0
        : currentIndex + 1;

    const next = elements[nextIndex];
    if (next) focusFromKeyboard(next);
  }
}
