import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../core/announce.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../core/announce.js')>()),
  announce: vi.fn(),
}));

import './define.js';
import { announce } from '../../core/announce.js';
import { resetStrings, setStrings } from '../../core/strings.js';
import type { ButtonElement } from './button.element.js';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function mount(html: string, attrs = ''): { host: ButtonElement; button: HTMLButtonElement } {
  document.body.innerHTML = `<a11y-button ${attrs}>${html}</a11y-button>`;
  const host = document.querySelector('a11y-button')!;
  return { host, button: host.querySelector('button')! };
}

const reasonOf = (button: HTMLButtonElement) =>
  (button.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent)
    .filter(Boolean);

beforeEach(() => {
  vi.mocked(announce).mockClear();
});

afterEach(() => {
  document.body.innerHTML = '';
  resetStrings();
  vi.restoreAllMocks();
});

describe('a11y-button — available', () => {
  it('leaves the button as authored', () => {
    const { button } = mount('<button type="button" aria-describedby="x">Copy</button>');
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBe('x');
    expect(button.nextElementSibling).toBeNull();
  });

  it('lets clicks through', () => {
    const { button } = mount('<button type="button">Copy</button>');
    const onClick = vi.fn();
    button.addEventListener('click', onClick);
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('a11y-button — disabled-reason', () => {
  it('stays focusable, gets aria-disabled and the reason as its description, keeping its own ids', () => {
    const { button } = mount('<button type="button" aria-describedby="own">Copy</button><span id="own">Copies JSON.</span>', 'disabled-reason="Type or paste JSON first."');
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(reasonOf(button)).toEqual(['Copies JSON.', 'Type or paste JSON first.']);
    const reason = button.nextElementSibling as HTMLElement;
    expect(reason.className).toBe('a11y-button__reason');
    expect(reason.style.position).toBe('absolute'); // hidden even without the stylesheet
    expect(button.contains(reason)).toBe(false); // a child would join the button's name
  });

  it('blocks clicks before any listener on the button or its ancestors, and cancels the default', () => {
    const { host, button } = mount('<button type="button">Copy</button>', 'disabled-reason="Not yet."');
    const onButton = vi.fn();
    const onHost = vi.fn();
    const onDocument = vi.fn();
    button.addEventListener('click', onButton);
    button.addEventListener('click', onButton, true);
    host.addEventListener('click', onHost);
    document.addEventListener('click', onDocument);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    button.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onButton).not.toHaveBeenCalled();
    expect(onHost).not.toHaveBeenCalled();
    expect(onDocument).not.toHaveBeenCalled();
  });

  it('does not submit its form when clicked (Enter in a field: see e2e)', () => {
    document.body.innerHTML = `<form><input name="q"><a11y-button disabled-reason="Not yet."><button>Send</button></a11y-button></form>`;
    const form = document.querySelector('form')!;
    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener('submit', onSubmit);
    document.querySelector('button')!.click();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('becomes available again when the reason is removed or emptied, undoing everything', async () => {
    const { host, button } = mount('<button type="button" aria-describedby="own">Copy</button>', 'disabled-reason="Not yet."');
    host.setAttribute('disabled-reason', '');
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBe('own');
    expect(host.querySelector('.a11y-button__reason')).toBeNull();

    host.disabledReason = 'Again.';
    expect(reasonOf(button)).toEqual(['Again.']);
    host.removeAttribute('disabled-reason');
    await flush();
    expect(button.getAttribute('aria-disabled')).toBeNull();
    const onClick = vi.fn();
    button.addEventListener('click', onClick);
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('updates the reason text in place', () => {
    const { host, button } = mount('<button type="button">Copy</button>', 'disabled-reason="One."');
    const id = button.getAttribute('aria-describedby');
    host.setAttribute('disabled-reason', 'Two.');
    expect(button.getAttribute('aria-describedby')).toBe(id);
    expect(reasonOf(button)).toEqual(['Two.']);
  });

  it('never removes an aria-disabled the consumer set themselves', () => {
    const { host, button } = mount('<button type="button" aria-disabled="true">Copy</button>', 'disabled-reason="Not yet."');
    host.removeAttribute('disabled-reason');
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('follows a button that replaces the first one', async () => {
    const { host } = mount('<button type="button">Old</button>', 'disabled-reason="Not yet."');
    host.innerHTML = '<button type="button">New</button>';
    await flush();
    const button = host.querySelector('button')!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(reasonOf(button)).toEqual(['Not yet.']);
  });
});

describe('a11y-button — busy', () => {
  it('is unavailable, leaves aria-busy alone, adds nothing to the button and announces once', () => {
    const { host, button } = mount('<button type="button">Pay</button>', 'busy');
    expect(button.getAttribute('aria-busy')).toBeNull(); // meant for regions; on a button, screen readers ignore it or call it not ready
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.innerHTML).toBe('Pay');
    expect(announce).toHaveBeenCalledOnce();
    expect(announce).toHaveBeenCalledWith('Working…');

    const onClick = vi.fn();
    button.addEventListener('click', onClick);
    button.click();
    button.click();
    expect(onClick).not.toHaveBeenCalled();

    host.setAttribute('busy-label', 'Still going'); // re-syncs, but busy hasn't restarted
    expect(announce).toHaveBeenCalledOnce();
  });

  it('announces busy-label, then setStrings({ buttonBusy }), each time busy starts again', () => {
    const { host, button } = mount('<button type="button">Pay</button>');
    host.busy = true;
    host.busy = false;
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.getAttribute('aria-disabled')).toBeNull();

    host.setAttribute('busy-label', 'Redirecting to checkout…');
    host.busy = true;
    host.removeAttribute('busy');
    host.removeAttribute('busy-label');
    setStrings({ buttonBusy: 'En cours…' });
    host.busy = true;
    expect(vi.mocked(announce).mock.calls).toEqual([['Working…'], ['Redirecting to checkout…'], ['En cours…']]);
  });

  it('busy with a reason: both described and unavailable; ending busy keeps it unavailable', () => {
    const { host, button } = mount('<button type="button">Pay</button>', 'busy disabled-reason="Not yet."');
    expect(reasonOf(button)).toEqual(['Not yet.']);
    host.busy = false;
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });
});

describe('a11y-button — no name', () => {
  it('warns once for an unnamed icon button', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { host } = mount('<button type="button"><svg aria-hidden="true"></svg></button>');
    host.busy = true;
    host.busy = false;
    expect(warn).toHaveBeenCalledOnce();
  });

  it('does not warn when the button has text, aria-label, aria-labelledby or title', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const button of ['<button>Copy</button>', '<button aria-label="Copy"></button>', '<button aria-labelledby="x"></button>', '<button title="Copy"></button>']) {
      mount(button);
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not warn for an icon button named by its image', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const button of ['<button><img src="copy.svg" alt="Copy"></button>', '<button><svg role="img" aria-label="Copy"></svg></button>']) {
      mount(button);
    }
    expect(warn).not.toHaveBeenCalled();
  });
});
