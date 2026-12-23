import { A11yWrapperElement } from '../../core/a11y-wrapper-element.js';
import { announce } from '../../core/announce.js';
import { syncAttr } from '../../core/dom-sync.js';
import { HIDDEN_TEXT_ID_PREFIX, hiddenTextId } from '../../core/hidden-text.js';
import { nextId } from '../../core/ids.js';
import { formatString, getString } from '../../core/strings.js';
import { doc } from '../../core/safe-dom.js';

/** Whether a link `target` opens a new browsing context — `_blank` or a named window, not `_self`/`_parent`/`_top`. */
function opensNewContext(target: string | null): boolean {
  return !!target && (target === '_blank' || !target.startsWith('_'));
}

const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6, [role="heading"]';

/** The target's name for the navigation announcement — its label or heading, never its whole content. */
function targetName(target: HTMLElement, id: string): string {
  const label = target.getAttribute('aria-label')?.trim();
  if (label) return label;

  const labelledBy = (target.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((ref) => doc.getElementById(ref)?.textContent?.trim() ?? '')
    .filter(Boolean)
    .join(' ');
  if (labelledBy) return labelledBy;

  const heading = target.matches(HEADING_SELECTOR) ? target : target.querySelector(HEADING_SELECTOR);
  return heading?.textContent?.trim() || id;
}

/** A fragment's percent-decoded id, or `null` when it holds a malformed escape sequence. */
function decodeFragment(fragment: string): string | null {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return null;
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** What this element added to a link for its new-tab name, to take off again. */
interface NewTabName {
  /** The ids appended to `aria-labelledby`, the suffix's last. */
  ids: string[];
  /** The `id` given to a link that had none, or `null`. */
  generatedId: string | null;
}

function labelledBy(anchor: HTMLAnchorElement): string[] {
  return (anchor.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
}

/** The prefix of the `id` given to a link that had none, so it can name itself. */
const LINK_ID_PREFIX = 'a11y-anchor';

/**
 * The link's own `aria-labelledby` ids, without what this element appended (`added`): taken off
 * the end, where it wrote them. When the page has rewritten the list since, or the link is a copy
 * of one set up elsewhere (a clone carries its list), only suffix ids are dropped: the others (the
 * link's own id among them) are the page's choice.
 */
function ownLabelledBy(anchor: HTMLAnchorElement, added: readonly string[]): string[] {
  const ids = labelledBy(anchor);
  const start = ids.length - added.length;
  if (added.length && start >= 0 && added.every((id, i) => ids[start + i] === id)) return ids.slice(0, start);
  return ids.filter((id) => !id.startsWith(HIDDEN_TEXT_ID_PREFIX));
}

/**
 * Gives a copied link (`cloneNode()`, a carousel's loop copies) its own id when it carries the one
 * generated for the link it was copied from, which another element holds first. Returns the id it
 * dropped, to take out of the link's list too, or `null`.
 */
function renameCopiedId(anchor: HTMLAnchorElement): string | null {
  const id = anchor.id;
  if (!id.startsWith(`${LINK_ID_PREFIX}-`) || doc.getElementById(id) === anchor) return null;
  anchor.id = nextId(LINK_ID_PREFIX);
  return id;
}

/** Targets currently made focusable by a jump, mapped to their own `tabindex` (`null` = none) to restore on blur. */
const pendingTabindexRestores = new WeakMap<HTMLElement, string | null>();

/**
 * Enhances a real, consumer-authored `<a href>`:
 *
 * - **New-context links** (`target="_blank"` or a named target — not
 *   `_self`/`_parent`/`_top`): adds `noopener noreferrer` to `rel`
 *   (security — an opened page can't reach back via `window.opener`) and
 *   appends "(opens in new tab)" to the accessible name, so it isn't a
 *   surprise to screen-reader/keyboard users. The link names itself plus a
 *   hidden suffix, `aria-labelledby="<its id> <suffix id>"`, so its own name
 *   (`aria-label`, text, `<img alt>`…) stays live, and nothing is inserted
 *   into markup a framework renders: the suffix is in `hiddenTextId()`'s
 *   container. A link with its own `aria-labelledby` gets the suffix id
 *   appended. It may get a generated `id`.
 * - **Internal same-page anchors** (`href="#id"`): native browser jump-links
 *   are jarring for keyboard/AT users — no scroll animation, and focus isn't
 *   moved to the target, so subsequent Tab presses continue from wherever
 *   focus happened to be. This smooth-scrolls to the target (instantly under
 *   `prefers-reduced-motion: reduce`), moves focus to it (temporarily made
 *   focusable via `tabindex="-1"`, its own `tabindex` restored on blur), and
 *   announces the navigation — by the target's label or heading — through a
 *   live region for screen-reader users. The fragment is still added to the
 *   URL and history (`history.pushState`, so no `hashchange` and no
 *   `:target` update). A link whose target doesn't exist is left to the
 *   browser. Like any link, it follows on Enter only: Space scrolls the page.
 *
 * Both built-in strings can be translated: `new-tab-label="…"` /
 * `navigated-label="… {name}"` on this element, else `setStrings({
 * opensInNewTab, navigatedTo })`.
 *
 * ```html
 * <a11y-anchor><a href="#section-2">Jump to section 2</a></a11y-anchor>
 * <a11y-anchor><a href="https://example.com" target="_blank">External site</a></a11y-anchor>
 * ```
 */
export class AnchorElement extends A11yWrapperElement {
  static get observedAttributes(): string[] {
    return ['new-tab-label', 'navigated-label'];
  }

  private _newTabNames = new WeakMap<HTMLAnchorElement, NewTabName>();

  protected override _sync(): void {
    const anchor = this.querySelector<HTMLAnchorElement>('a[href]');
    if (!anchor) return;

    const newTab = opensNewContext(anchor.getAttribute('target'));
    if (newTab) {
      const rel = new Set((anchor.getAttribute('rel') ?? '').split(/\s+/).filter(Boolean));
      rel.add('noopener').add('noreferrer');
      syncAttr(anchor, 'rel', [...rel].join(' '));
    }
    this._syncNewTabName(anchor, newTab);

    // `href` is read at activation time, not captured here, so a link
    // whose href changes later is handled according to its current value.
    this.wireOnce(anchor, () => {
      const activate = (e: Event): void => {
        const href = anchor.getAttribute('href') ?? '';
        if (!href.startsWith('#') || href.length < 2) return; // not a same-page anchor: native behavior
        const id = decodeFragment(href.slice(1));
        const target = id === null ? null : doc.getElementById(id);
        if (!id || !target) return; // malformed, or nothing to jump to: leave it to the browser
        e.preventDefault();
        // The URL and history still get the fragment, as on a native jump (back returns here).
        if (location.hash !== href) history.pushState(history.state, '', href);
        this._activateInternalAnchor(target, id);
      };
      this.listen(anchor, 'click', activate);
      // The page may have removed the suffix since: put it back before a screen reader reads the link.
      this.listen(anchor, 'focus', () => this._sync());
    });
  }

  protected override onStringsChange(): void {
    this._sync();
  }

  /** Points `aria-labelledby` at the link itself and the suffix, or takes off what it added. */
  private _syncNewTabName(anchor: HTMLAnchorElement, newTab: boolean): void {
    const added = this._newTabNames.get(anchor) ?? { ids: [], generatedId: null };
    const copiedId = added.generatedId ? null : renameCopiedId(anchor);
    const own = ownLabelledBy(anchor, added.ids).filter((id) => id !== copiedId);
    const suffixText = this.getAttribute('new-tab-label') ?? getString('opensInNewTab');
    const suffixId = newTab && suffixText.trim() ? hiddenTextId(anchor, suffixText) : null;

    if (!suffixId) {
      syncAttr(anchor, 'aria-labelledby', own.length ? own.join(' ') : null);
      if (added.generatedId && anchor.id === added.generatedId) anchor.removeAttribute('id');
      this._newTabNames.delete(anchor);
      return;
    }
    // Its own list names it; else it names itself (its aria-label, or its content).
    let generatedId = added.generatedId ?? (copiedId ? anchor.id : null);
    if (!own.length && !anchor.id) anchor.id = generatedId = nextId(LINK_ID_PREFIX);
    const ids = own.length ? [suffixId] : [anchor.id, suffixId];
    syncAttr(anchor, 'aria-labelledby', [...own, ...ids].join(' '));
    this._newTabNames.set(anchor, { ids, generatedId });
  }

  private _activateInternalAnchor(target: HTMLElement, id: string): void {
    target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });

    setTimeout(() => {
      // A jump before the previous one's blur must not record our own -1 as the original.
      if (!pendingTabindexRestores.has(target)) {
        pendingTabindexRestores.set(target, target.getAttribute('tabindex'));
        target.addEventListener(
          'blur',
          () => {
            syncAttr(target, 'tabindex', pendingTabindexRestores.get(target) ?? null);
            pendingTabindexRestores.delete(target);
          },
          { once: true },
        );
      }
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }, 100);

    const template = this.getAttribute('navigated-label') ?? getString('navigatedTo');
    announce(formatString(template, { name: targetName(target, id) }));
  }
}
