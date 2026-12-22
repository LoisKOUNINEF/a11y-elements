import { afterEach, describe, expect, it } from 'vitest';
import { hasAccessibleName } from './accessible-name.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function button(html: string): HTMLButtonElement {
  document.body.innerHTML = html;
  return document.querySelector('button')!;
}

describe('hasAccessibleName', () => {
  it.each([
    ['text', '<button>Copy</button>'],
    ['aria-label', '<button aria-label="Copy"></button>'],
    ['aria-labelledby, even before its label renders', '<button aria-labelledby="later"></button>'],
    ['title', '<button title="Copy"></button>'],
    ['a <label for>', '<label for="b">Copy</label><button id="b"></button>'],
    ['an <img alt>', '<button><img src="x.svg" alt="Copy"></button>'],
    ['an <svg role="img" aria-label>', '<button><svg role="img" aria-label="Copy"></svg></button>'],
    ['an <svg role="img" aria-labelledby>', '<button><svg role="img" aria-labelledby="t"><title id="t">Copy</title></svg></button>'],
    ['an <svg><title>', '<button><svg><title>Copy</title></svg></button>'],
  ])('counts %s', (_, html) => {
    expect(hasAccessibleName(button(html))).toBe(true);
  });

  it.each([
    ['nothing', '<button></button>'],
    ['blank attributes and text', '<button aria-label=" " title="" aria-labelledby=" ">  </button>'],
    ['a decorative icon', '<button><svg aria-hidden="true"></svg></button>'],
    ['an <img alt="">', '<button><img src="x.svg" alt=""></button>'],
    ['an <img> without alt', '<button><img src="x.svg"></button>'],
    ['an aria-label on a non-image child', '<button><span aria-label="Copy"></span></button>'],
    ['an empty <label for>', '<label for="b"> </label><button id="b"></button>'],
  ])('does not count %s', (_, html) => {
    expect(hasAccessibleName(button(html))).toBe(false);
  });
});
