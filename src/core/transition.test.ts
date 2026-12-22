import { afterEach, describe, expect, it, vi } from 'vitest';
import { whenTransitionDone } from './transition.js';
import { TransitionedHide } from './transitioned-hide.js';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

function box(transition = ''): HTMLElement {
  const el = document.createElement('div');
  if (transition) el.style.cssText = transition;
  document.body.appendChild(el);
  return el;
}

describe('whenTransitionDone', () => {
  it('calls done synchronously when the element has no transition', () => {
    const done = vi.fn();
    whenTransitionDone(box(), done);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('waits for a transitionend targeting the element itself, ignoring bubbled ones', () => {
    const el = box('transition-duration: 0.3s');
    const child = el.appendChild(document.createElement('span'));
    const done = vi.fn();
    whenTransitionDone(el, done);

    child.dispatchEvent(new Event('transitionend', { bubbles: true }));
    expect(done).not.toHaveBeenCalled();
    el.dispatchEvent(new Event('transitionend'));
    el.dispatchEvent(new Event('transitionend'));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('repeats a shorter duration list across the properties, as CSS does, when sizing the fallback timer', () => {
    vi.useFakeTimers();
    // transform: 0.1s + 0.2s delay = 0.3s, the longest, though only one duration is listed.
    const el = box('transition-property: opacity, transform; transition-duration: 0.1s; transition-delay: 0s, 0.2s');
    const done = vi.fn();
    whenTransitionDone(el, done);
    vi.advanceTimersByTime(200);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("doesn't end on the transitionend of a shorter property", () => {
    const el = box('transition-property: opacity, transform; transition-duration: 0.15s, 0.3s');
    const done = vi.fn();
    whenTransitionDone(el, done);
    const end = (propertyName: string) => Object.assign(new Event('transitionend'), { propertyName });
    el.dispatchEvent(end('opacity'));
    expect(done).not.toHaveBeenCalled();
    el.dispatchEvent(end('transform'));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('falls back to a timeout just past duration + delay if transitionend never arrives', () => {
    vi.useFakeTimers();
    const el = box('transition-duration: 200ms, 0.1s; transition-delay: 100ms');
    const done = vi.fn();
    whenTransitionDone(el, done);
    vi.advanceTimersByTime(349);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('returns a cancel function that prevents done from ever running', () => {
    vi.useFakeTimers();
    const el = box('transition-duration: 0.3s');
    const done = vi.fn();
    const cancel = whenTransitionDone(el, done);
    cancel();
    el.dispatchEvent(new Event('transitionend'));
    vi.advanceTimersByTime(1000);
    expect(done).not.toHaveBeenCalled();
  });
});

describe('TransitionedHide', () => {
  it('finishes at once when immediate, without leaving', () => {
    const hide = new TransitionedHide();
    const finish = vi.fn();
    const leave = vi.fn();
    hide.start(box('transition-duration: 0.3s'), finish, { immediate: true, leave });
    expect(finish).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();
    expect(hide.pending).toBe(false);
  });

  it('finishes at once when there is no transition, and is no longer pending', () => {
    const hide = new TransitionedHide();
    const finish = vi.fn();
    const leave = vi.fn();
    hide.start(box(), finish, { leave });
    expect(leave).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledTimes(1);
    expect(hide.pending).toBe(false);
  });

  it('waits for the transition after leaving; flush() finishes once, early', () => {
    vi.useFakeTimers();
    const el = box('transition-duration: 0.3s');
    const hide = new TransitionedHide();
    const finish = vi.fn();
    hide.start(el, finish, { leave: () => el.classList.remove('open') });
    expect(hide.pending).toBe(true);
    expect(finish).not.toHaveBeenCalled();
    hide.flush();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(hide.pending).toBe(false);
    el.dispatchEvent(new Event('transitionend'));
    vi.advanceTimersByTime(1000);
    hide.flush();
    expect(finish).toHaveBeenCalledTimes(1); // the wait was cancelled
  });

  it('finishes when the transition ends', () => {
    const el = box('transition-duration: 0.3s');
    const hide = new TransitionedHide();
    const finish = vi.fn();
    hide.start(el, finish, { leave: () => {} });
    el.dispatchEvent(new Event('transitionend'));
    expect(finish).toHaveBeenCalledTimes(1);
    expect(hide.pending).toBe(false);
  });
});
