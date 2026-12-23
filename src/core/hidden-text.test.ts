import { afterEach, describe, expect, it } from 'vitest';
import { HIDDEN_TEXT_CLASS, hiddenTextId } from './hidden-text.js';
import { inertOutside } from './inert-layers.js';

afterEach(() => {
  document.body.innerHTML = '';
});

const containers = () => document.querySelectorAll(`.${HIDDEN_TEXT_CLASS}`);

describe('hiddenTextId', () => {
  it('holds the text in a never-displayed container at the end of <body>', () => {
    const node = document.body.appendChild(document.createElement('a'));
    const id = hiddenTextId(node, '(opens in new tab)')!;
    const span = document.getElementById(id)!;
    expect(span.textContent).toBe('(opens in new tab)');
    const container = span.parentElement!;
    expect(container.parentElement).toBe(document.body);
    expect(container.hidden).toBe(true);
    expect(container.style.getPropertyValue('display')).toBe('none');
    expect(container.style.getPropertyPriority('display')).toBe('important');
  });

  it('shares one element per text, and one container, also with a container another bundle made', () => {
    const other = document.createElement('div'); // as another copy of the library would have left it
    other.className = HIDDEN_TEXT_CLASS;
    document.body.append(other);
    const node = document.body.appendChild(document.createElement('a'));
    const a = hiddenTextId(node, 'one');
    expect(hiddenTextId(node, 'one')).toBe(a);
    expect(hiddenTextId(node, 'two')).not.toBe(a);
    expect(containers()).toHaveLength(1);
    expect(other.children).toHaveLength(2);
  });

  it('creates it again after the page removed it', () => {
    const node = document.body.appendChild(document.createElement('a'));
    hiddenTextId(node, 'one');
    containers()[0]!.remove();
    const id = hiddenTextId(node, 'one')!;
    expect(document.getElementById(id)?.textContent).toBe('one');
  });

  it('returns null for a node that is not connected', () => {
    expect(hiddenTextId(document.createElement('a'), 'one')).toBeNull();
    expect(containers()).toHaveLength(0);
  });

  it('is never made inert by a modal layer, unlike the rest of the page', () => {
    const page = document.body.appendChild(document.createElement('main'));
    hiddenTextId(page, 'one');
    const modal = document.body.appendChild(document.createElement('div'));
    const release = inertOutside(modal);
    expect(page.hasAttribute('inert')).toBe(true);
    expect(containers()[0]!.hasAttribute('inert')).toBe(false);
    release();
  });
});
