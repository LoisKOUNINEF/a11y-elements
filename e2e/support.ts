import type { Page } from '@playwright/test';

/** Loads the page with every element defined, then puts `html` in `<body>`. */
export async function loadPage(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-modal'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
  }, html);
}

/** Whether focus is inside `selector`, looking through shadow roots. */
export function focusInside(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((sel) => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    const root = document.querySelector(sel);
    return !!active && !!root && (root.contains(active) || root.contains((active.getRootNode() as ShadowRoot).host ?? null));
  }, selector);
}
