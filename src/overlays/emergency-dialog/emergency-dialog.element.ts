import { A11yModalOverlayElement } from '../core/a11y-modal-overlay-element.js';

/**
 * A modal that cannot be dismissed except programmatically — no close
 * button, no backdrop-click-to-close, no Escape. For things the user must
 * consciously resolve (e.g. "your session is about to expire").
 *
 * The `non-dismissible` attribute has no effect here: the `dismissible`
 * getter always returns `false`, so this safety property can't be relaxed
 * by an attribute. Its role is `alertdialog`: screen readers announce it as
 * an alert. Point `dialog-description` at its message so that is read too.
 *
 * ```html
 * <a11y-emergency-dialog dialog-description="expiry-message">
 *   <h2>Session expiring</h2>
 *   <p id="expiry-message">You'll be signed out in 2 minutes.</p>…
 * </a11y-emergency-dialog>
 * ```
 */
export class EmergencyDialogElement extends A11yModalOverlayElement {
  override get dismissible(): boolean {
    return false;
  }

  protected override dialogRole(): 'alertdialog' {
    return 'alertdialog';
  }

  protected override createBackdrop(): HTMLElement {
    const el = super.createBackdrop();
    el.classList.add('a11y-emergency-dialog-overlay');
    return el;
  }

  protected override createWrapper(): HTMLElement {
    const el = super.createWrapper();
    el.classList.add('a11y-emergency-dialog-wrapper');
    return el;
  }
}
