import { afterEach, describe, expect, it } from 'vitest';
import './define.js';
import { resetStrings, setStrings } from '../../core/strings.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function mount(attrs: Record<string, string> = {}): HTMLElement {
  const el = document.createElement('a11y-progress');
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  document.body.appendChild(el);
  return el;
}

describe('a11y-progress', () => {
  it('applies the a11y-progress class to itself', () => {
    expect(mount().classList.contains('a11y-progress')).toBe(true);
  });

  it('renders no value attribute (indeterminate) when value is not given', () => {
    const bar = mount().querySelector('progress')!;
    expect(bar.hasAttribute('value')).toBe(false);
  });

  it('renders value="0" explicitly, not as indeterminate', () => {
    const bar = mount({ value: '0' }).querySelector('progress')!;
    expect(bar.getAttribute('value')).toBe('0');
  });

  it('defaults max to 100 and respects a custom max', () => {
    expect(mount().querySelector('progress')!.getAttribute('max')).toBe('100');
    expect(mount({ max: '50' }).querySelector('progress')!.getAttribute('max')).toBe('50');
  });

  it.each(['abc', '', '  ', 'NaN', 'Infinity'])('treats value=%j as indeterminate, not 0', (value) => {
    const el = mount({ value }) as HTMLElement & { value?: number };
    expect(el.value).toBeUndefined();
    expect(el.querySelector('progress')!.hasAttribute('value')).toBe(false);
  });

  it.each(['0', '-5', 'abc', ''])('falls back to max=100 for max=%j', (max) => {
    const el = mount({ value: '50', max }) as HTMLElement & { max: number };
    expect(el.max).toBe(100);
    expect(el.querySelector('progress')!.getAttribute('max')).toBe('100');
  });

  it('keeps the same <progress> across updates, patching its attributes', () => {
    const el = mount({ value: '10', label: 'Uploading…' });
    const bar = el.querySelector('progress')!;
    const labelSpan = el.querySelector('.a11y-progress__label')!;
    el.setAttribute('value', '60');
    el.setAttribute('label', 'Almost done');
    expect(el.querySelector('progress')).toBe(bar);
    expect(el.querySelector('.a11y-progress__label')).toBe(labelSpan);
    expect(bar.getAttribute('value')).toBe('60');
    expect(labelSpan.textContent).toBe('Almost done');

    el.removeAttribute('value');
    el.removeAttribute('label');
    expect(el.querySelector('progress')).toBe(bar);
    expect(bar.hasAttribute('value')).toBe(false);
    expect(bar.hasAttribute('aria-labelledby')).toBe(false);
    expect(bar.getAttribute('aria-label')).toBe('Progress');
    expect(el.querySelector('.a11y-progress__label')).toBeNull();
  });

  it('renders a visible label and links it via aria-labelledby, not a wrapping <label>', () => {
    const el = mount({ label: 'Uploading…' });
    const labelSpan = el.querySelector('.a11y-progress__label')!;
    const bar = el.querySelector('progress')!;
    expect(labelSpan.textContent).toBe('Uploading…');
    expect(labelSpan.tagName).not.toBe('LABEL');
    expect(bar.getAttribute('aria-labelledby')).toBe(labelSpan.id);
  });

  it('falls back to aria-label on the bar when there is no visible label', () => {
    const el = mount({ 'aria-label': 'Upload progress' });
    expect(el.querySelector('.a11y-progress__label')).toBeNull();
    expect(el.querySelector('progress')!.getAttribute('aria-label')).toBe('Upload progress');
  });

  it('prefers the visible label over aria-label when both are given', () => {
    const el = mount({ label: 'Uploading…', 'aria-label': 'ignored' });
    const bar = el.querySelector('progress')!;
    expect(bar.hasAttribute('aria-labelledby')).toBe(true);
    expect(bar.hasAttribute('aria-label')).toBe(false);
  });

  it('falls back to a generic aria-label="Progress" when neither label nor aria-label is given', () => {
    const bar = mount().querySelector('progress')!;
    expect(bar.hasAttribute('aria-labelledby')).toBe(false);
    expect(bar.getAttribute('aria-label')).toBe('Progress');
  });

  it('moves the host aria-label onto the <progress>: the host has no role, so it may not carry a name', () => {
    const el = mount({ 'aria-label': 'Upload' });
    expect(el.hasAttribute('aria-label')).toBe(false);
    expect(el.querySelector('progress')!.getAttribute('aria-label')).toBe('Upload');
    el.setAttribute('aria-label', 'Download');
    expect(el.hasAttribute('aria-label')).toBe(false);
    expect(el.querySelector('progress')!.getAttribute('aria-label')).toBe('Download');
    el.setAttribute('value', '5');
    expect(el.querySelector('progress')!.getAttribute('aria-label')).toBe('Download');
  });
});

describe('a11y-progress — translated fallback name', () => {
  afterEach(() => resetStrings());

  const name = (el: HTMLElement): string | null => el.querySelector('progress')!.getAttribute('aria-label');

  it('defaults to "Progress"', () => {
    expect(name(mount())).toBe('Progress');
  });

  it('uses setStrings({ progress }) for new and already-mounted bars', () => {
    const mounted = mount({ value: '10' });
    setStrings({ progress: 'Avancement' });
    expect(name(mounted)).toBe('Avancement');
    expect(mounted.querySelector('progress')!.getAttribute('value')).toBe('10');
    expect(name(mount())).toBe('Avancement');
  });

  it('lets aria-label win over setStrings', () => {
    setStrings({ progress: 'Avancement' });
    expect(name(mount({ 'aria-label': 'Upload' }))).toBe('Upload');
  });
});
