import { afterEach, describe, expect, it, vi } from 'vitest';
import './define.js';
import { resetStrings, setStrings } from '../../core/strings.js';

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.classList.remove('a11y-no-scroll');
});

function mount(innerHtml = '<h2>Settings</h2><p>Body</p>'): HTMLElement {
  const el = document.createElement('a11y-modal');
  el.innerHTML = innerHtml;
  document.body.appendChild(el);
  return el;
}

/** Focus moves into a modal once it's shown: the frame after it opens (no transition under jsdom). */
const shown = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe('a11y-modal', () => {
  it('opens declaratively via the open attribute', () => {
    const el = document.createElement('a11y-modal');
    el.innerHTML = '<h2>Title</h2>';
    el.setAttribute('open', '');
    document.body.appendChild(el);
    expect(document.querySelector('.a11y-modal-overlay')).not.toBeNull();
  });

  it('applies a11y-modal-wrapper--fullscreen when the fullscreen attribute is set', () => {
    const el = mount();
    el.setAttribute('fullscreen', '');
    (el as any).open = true;
    expect(document.querySelector('.a11y-modal-wrapper')!.classList.contains('a11y-modal-wrapper--fullscreen')).toBe(true);
    expect(document.querySelector('.a11y-modal-overlay')!.classList.contains('a11y-modal-overlay--fullscreen')).toBe(true);
  });

  it('calls onClose after the close transition completes, not immediately on close()', () => {
    const el = mount() as HTMLElement & { open: boolean; onClose?: () => void };
    const onClose = vi.fn();
    el.onClose = onClose;
    el.open = true;
    (document.querySelector('.a11y-modal-wrapper') as HTMLElement).style.transitionDuration = '0.3s';
    el.open = false;
    expect(onClose).not.toHaveBeenCalled();

    document.querySelector('.a11y-modal-wrapper')!.dispatchEvent(new Event('transitionend'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('emits the standardized a11y-overlay-open/close events', () => {
    const el = mount() as HTMLElement & { open: boolean };
    const openSpy = vi.fn();
    const closeSpy = vi.fn();
    document.addEventListener('a11y-overlay-open', openSpy);
    document.addEventListener('a11y-overlay-close', closeSpy);

    el.open = true;
    expect(openSpy).toHaveBeenCalledTimes(1);
    el.open = false; // no CSS transition in jsdom: closes immediately
    expect(closeSpy).toHaveBeenCalledTimes(1);

    document.removeEventListener('a11y-overlay-open', openSpy);
    document.removeEventListener('a11y-overlay-close', closeSpy);
  });
});

describe('a11y-modal — role and description', () => {
  const wrapper = () => document.querySelector('.a11y-modal-wrapper')!;

  it('is a dialog by default, an alertdialog with alert, also when alert changes while open', () => {
    const el = mount() as HTMLElement & { open: boolean; alert: boolean };
    el.open = true;
    expect(wrapper().getAttribute('role')).toBe('dialog');
    el.alert = true;
    expect(el.hasAttribute('alert')).toBe(true);
    expect(wrapper().getAttribute('role')).toBe('alertdialog');
    el.removeAttribute('alert');
    expect(wrapper().getAttribute('role')).toBe('dialog');
  });

  it('is described by dialog-description (an id, else a selector in its content), and follows it', () => {
    const el = mount('<h2>Delete?</h2><p class="msg">Gone for good.</p><p id="other">Other</p>') as HTMLElement & { open: boolean };
    el.setAttribute('dialog-description', '.msg');
    el.open = true;
    const msg = el.querySelector('.msg')!;
    expect(wrapper().getAttribute('aria-describedby')).toBe(msg.id);
    expect(msg.id).not.toBe('');
    el.setAttribute('dialog-description', 'other');
    expect(wrapper().getAttribute('aria-describedby')).toBe('other');
    el.setAttribute('dialog-description', '.missing');
    expect(wrapper().hasAttribute('aria-describedby')).toBe(false);
    expect(wrapper().getAttribute('aria-labelledby')).toBe(el.querySelector('h2')!.id); // the name is kept
  });

  it('has no description without dialog-description, and ignores an id outside its content', () => {
    document.body.insertAdjacentHTML('beforeend', '<p id="outside">Elsewhere</p>');
    const el = mount() as HTMLElement & { open: boolean };
    el.open = true;
    expect(wrapper().hasAttribute('aria-describedby')).toBe(false);
    el.setAttribute('dialog-description', 'outside');
    expect(wrapper().hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('a11y-modal — translated close button', () => {
  afterEach(() => resetStrings());

  const closeLabel = (): string | null => document.querySelector('.a11y-modal-close-button')!.getAttribute('aria-label');

  it('defaults to "Close dialog"', () => {
    (mount() as any).open = true;
    expect(closeLabel()).toBe('Close dialog');
  });

  it('uses setStrings({ closeDialog }), relabelling an open modal', () => {
    (mount() as any).open = true;
    setStrings({ closeDialog: 'Fermer' });
    expect(closeLabel()).toBe('Fermer');
  });

  it('lets close-label win over setStrings, and follows it when it changes', () => {
    const el = mount();
    el.setAttribute('close-label', 'Schließen');
    (el as any).open = true;
    setStrings({ closeDialog: 'Fermer' });
    expect(closeLabel()).toBe('Schließen');
    el.setAttribute('close-label', 'Chiudi');
    expect(closeLabel()).toBe('Chiudi');
    el.removeAttribute('close-label');
    expect(closeLabel()).toBe('Fermer');
  });
});

describe('a11y-modal initial focus', () => {
  const body = '<h2>Delete?</h2><input id="name"><button class="cancel">Cancel</button><button>Delete</button>';

  it('focuses the × close button by default', async () => {
    const el = mount(body) as HTMLElement & { open: boolean };
    el.open = true;
    await shown();
    expect(document.activeElement).toBe(el.querySelector('.a11y-modal-close-button'));
  });

  it('focuses the element whose id is initial-focus', async () => {
    const el = mount(body) as HTMLElement & { open: boolean };
    el.setAttribute('initial-focus', 'name');
    el.open = true;
    await shown();
    expect(document.activeElement).toBe(el.querySelector('#name'));
  });

  it('accepts a selector', async () => {
    const el = mount(body) as HTMLElement & { open: boolean };
    el.setAttribute('initial-focus', '.cancel');
    el.open = true;
    await shown();
    expect(document.activeElement).toBe(el.querySelector('.cancel'));
  });

  it('honours a descendant with autofocus', async () => {
    const el = mount(body.replace('<button class="cancel">', '<button class="cancel" autofocus>')) as HTMLElement & {
      open: boolean;
    };
    el.open = true;
    await shown();
    expect(document.activeElement).toBe(el.querySelector('.cancel'));
  });

  it('falls back to the first focusable element when the target is missing, invalid or disabled', async () => {
    for (const ref of ['missing', '[[', '#off']) {
      const el = mount(`${body}<button id="off" disabled>Off</button>`) as HTMLElement & { open: boolean };
      el.setAttribute('initial-focus', ref);
      el.open = true;
      await shown();
      expect(document.activeElement, ref).toBe(el.querySelector('.a11y-modal-close-button'));
      el.remove();
    }
  });

  it("ignores an id that's outside the modal", async () => {
    document.body.insertAdjacentHTML('beforeend', '<button id="outside">Outside</button>');
    const el = mount(body) as HTMLElement & { open: boolean };
    el.setAttribute('initial-focus', 'outside');
    el.open = true;
    await shown();
    expect(document.activeElement).toBe(el.querySelector('.a11y-modal-close-button'));
  });
});

describe('a11y-modal — page behind it', () => {
  it('makes the rest of <body> inert while open, and restores it on close', () => {
    const page = document.body.appendChild(document.createElement('main'));
    const trigger = page.appendChild(document.createElement('button'));
    const alreadyInert = document.body.appendChild(document.createElement('aside'));
    alreadyInert.setAttribute('inert', '');
    trigger.focus();

    const el = mount('<h2>Title</h2><button>OK</button>') as HTMLElement & { open: boolean };
    el.open = true;
    expect(page.hasAttribute('inert')).toBe(true);
    expect(document.querySelector('.a11y-modal-overlay')!.hasAttribute('inert')).toBe(false);

    el.open = false;
    expect(page.hasAttribute('inert')).toBe(false);
    expect(alreadyInert.hasAttribute('inert')).toBe(true); // not ours to undo
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps toast/banner regions reachable', () => {
    const region = document.body.appendChild(document.createElement('div'));
    region.className = 'a11y-passive-overlay-region';
    const el = mount() as HTMLElement & { open: boolean };
    el.open = true;
    expect(region.hasAttribute('inert')).toBe(false);
  });

  it('a modal opened from a modal inerts the first, and only gives back what it took', () => {
    const page = document.body.appendChild(document.createElement('main'));
    const first = mount('<h2>First</h2><button>OK</button>') as HTMLElement & { open: boolean };
    first.open = true;
    const second = mount('<h2>Second</h2><button>OK</button>') as HTMLElement & { open: boolean };
    second.open = true;
    const firstBackdrop = first.closest('.a11y-modal-overlay')!;
    expect(firstBackdrop.hasAttribute('inert')).toBe(true);

    second.open = false;
    expect(firstBackdrop.hasAttribute('inert')).toBe(false);
    expect(page.hasAttribute('inert')).toBe(true);
    first.open = false;
    expect(page.hasAttribute('inert')).toBe(false);
  });
});

describe('a11y-modal non-dismissible', () => {
  it('ignores Escape, like the backdrop and the missing close button', () => {
    const el = mount('<h2>Title</h2><button>OK</button>') as HTMLElement & { open: boolean };
    el.setAttribute('non-dismissible', '');
    el.open = true;
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(el.open).toBe(true);
    expect(document.querySelector('.a11y-modal-close-button')).toBeNull();
  });
});

describe('a11y-modal — attributes changed while open', () => {
  const escape = () =>
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

  it('non-dismissible removes the × button and stops Escape and backdrop clicks; removing it restores them', async () => {
    const el = mount('<h2>Title</h2><button>OK</button>') as HTMLElement & { open: boolean };
    el.open = true;
    await shown();
    expect(document.activeElement).toBe(document.querySelector('.a11y-modal-close-button'));

    el.setAttribute('non-dismissible', '');
    expect(document.querySelector('.a11y-modal-close-button')).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.a11y-modal-wrapper')); // not dropped to <body>
    escape();
    document.querySelector<HTMLElement>('.a11y-modal-overlay')!.click();
    expect(el.open).toBe(true);

    el.removeAttribute('non-dismissible');
    expect(document.querySelector('.a11y-modal-close-button')).not.toBeNull();
    escape();
    expect(el.open).toBe(false);
  });

  it('dialog-label renames it', () => {
    const el = mount('<h2 id="t">Title</h2>') as HTMLElement & { open: boolean };
    el.open = true;
    const wrapper = document.querySelector('.a11y-modal-wrapper')!;
    expect(wrapper.getAttribute('aria-labelledby')).toBe('t');
    el.setAttribute('dialog-label', 'Settings');
    expect(wrapper.getAttribute('aria-label')).toBe('Settings');
    expect(wrapper.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('fullscreen toggles the fullscreen chrome', () => {
    const el = mount() as HTMLElement & { open: boolean };
    el.open = true;
    el.setAttribute('fullscreen', '');
    expect(document.querySelector('.a11y-modal-wrapper')!.classList.contains('a11y-modal-wrapper--fullscreen')).toBe(true);
    expect(document.querySelector('.a11y-modal-overlay')!.classList.contains('a11y-modal-overlay--fullscreen')).toBe(true);
    el.removeAttribute('fullscreen');
    expect(document.querySelector('.a11y-modal-wrapper')!.classList.contains('a11y-modal-wrapper--fullscreen')).toBe(false);
  });
});

describe('a11y-modal close reason', () => {
  function openModal(): HTMLElement & { open: boolean; onClose?: (reason: string) => void } {
    const el = mount('<h2>Title</h2><button>OK</button>') as HTMLElement & {
      open: boolean;
      onClose?: (reason: string) => void;
    };
    el.open = true;
    return el;
  }

  function lastCloseDetail(spy: ReturnType<typeof vi.fn>): { name: string; element: Element; reason: string } {
    return (spy.mock.calls.at(-1)![0] as CustomEvent).detail;
  }

  it.each([
    ['escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))],
    ['backdrop', () => document.querySelector<HTMLElement>('.a11y-modal-overlay')!.click()],
    ['close-button', () => document.querySelector<HTMLElement>('.a11y-modal-close-button')!.click()],
  ])('reports %s to onClose and the close event', (reason, act) => {
    const el = openModal();
    const onClose = vi.fn();
    const closeSpy = vi.fn();
    el.onClose = onClose;
    el.addEventListener('a11y-overlay-close', closeSpy);

    act();
    expect(onClose).toHaveBeenCalledWith(reason);
    expect(lastCloseDetail(closeSpy)).toEqual({ name: 'a11y-modal', element: el, reason });
  });

  it('reports api for open = false', () => {
    const el = openModal();
    const onClose = vi.fn();
    el.onClose = onClose;
    el.open = false;
    expect(onClose).toHaveBeenCalledWith('api');
  });
});
