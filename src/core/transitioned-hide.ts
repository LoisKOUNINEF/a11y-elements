// Internal: not re-exported from `a11y-elements/core`.
import { whenTransitionDone } from './transition.js';

/**
 * A close that waits for its element's transition before tearing down, and
 * that can be completed early: when the element is reopened mid-close (so the
 * deferred teardown can't later undo the new opening), or closed again with
 * `immediate`.
 */
export class TransitionedHide {
  private _finish: (() => void) | null = null;
  private _cancelWait: (() => void) | null = null;

  /** Whether a close is waiting for its transition. */
  get pending(): boolean {
    return !!this._finish;
  }

  /**
   * Runs `finish` once: now when `immediate`, else after `leave()` (which
   * starts the closing transition, e.g. by removing an open class) and the
   * transition it starts on `el`.
   */
  start(el: Element, finish: () => void, { immediate, leave }: { immediate?: boolean; leave: () => void }): void {
    const done = (): void => {
      this._finish = null;
      this._cancelWait = null;
      finish();
    };
    this._finish = done;
    if (immediate) return done();
    leave();
    const cancel = whenTransitionDone(el, done);
    if (this._finish === done) this._cancelWait = cancel; // not when it already ran (no transition)
  }

  /** Completes the waiting close now, if there is one. */
  flush(): void {
    const finish = this._finish;
    if (!finish) return;
    this._cancelWait?.();
    finish();
  }
}
