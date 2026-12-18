import { FocusTrapHelper } from '../../core/focus-trap.js';
import type { A11yAnchoredOverlayElement, AnchoredFocusTrap } from './a11y-anchored-overlay-element.js';

/**
 * Gives an anchored overlay a focus trap: on while it has the `trap-focus` attribute (override
 * `wantsFocusTrap()` for another rule, as `<a11y-popover>` does with `interactive`). Escape then
 * closes it through the trap, and focus returns to where it was.
 *
 * Kept out of `A11yAnchoredOverlayElement` so overlays that never trap (tooltip, menus) don't
 * bundle `FocusTrapHelper`. Add `trap-focus` to your class's `observedAttributes` if it changes
 * while open matters to you; it is read each time the overlay opens.
 *
 * ```ts
 * class MyPanel extends withAnchoredFocusTrap(A11yAnchoredOverlayElement) { … }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withAnchoredFocusTrap<T extends abstract new (...args: any[]) => A11yAnchoredOverlayElement>(Base: T): T {
  abstract class AnchoredFocusTrapped extends Base {
    protected override wantsFocusTrap(): boolean {
      return this.boolAttr('trap-focus');
    }

    protected override createFocusTrap(wrapper: HTMLElement): AnchoredFocusTrap | null {
      return new FocusTrapHelper({ container: wrapper, options: this._focusTrapOptions() });
    }
  }
  return AnchoredFocusTrapped;
}
