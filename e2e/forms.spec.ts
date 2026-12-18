import { expect, test, type Page } from '@playwright/test';

/**
 * Field elements (`<a11y-input>`, `<a11y-textarea>`, `<a11y-file-input>`) in real forms. They are
 * form-associated through `ElementInternals`, which the jsdom unit tests only polyfill: real
 * validation, submission and reset only happen here.
 */

async function setUp(page: Page, html: string): Promise<void> {
  await page.goto('/e2e/page.html');
  await page.waitForFunction(() => !!customElements.get('a11y-input') && !!customElements.get('a11y-file-input'));
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
    const w = window as unknown as { submits: Record<string, string[]>[] };
    w.submits = [];
    const form = document.querySelector('form')!;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const entries: Record<string, string[]> = {};
      for (const [key, value] of data) (entries[key] ??= []).push(typeof value === 'string' ? value : value.name);
      w.submits.push(entries);
    });
  }, html);
}

const submits = (page: Page) => page.evaluate(() => (window as unknown as { submits: Record<string, string[]>[] }).submits);
const hostMatches = (page: Page, selector: string, pseudo: string) =>
  page.evaluate(([sel, p]) => document.querySelector(sel)!.matches(p), [selector, pseudo]);

test.describe('form fields', () => {
  test('a required, invalid a11y-input blocks the submit, shows its error and takes focus; a valid one submits once', async ({ page }) => {
    await setUp(
      page,
      `<form>
        <a11y-input type-mismatch-message="Enter an email like name@example.com" value-missing-message="Enter your email">
          <a11y-label>Email</a11y-label>
          <input type="email" name="email" required>
          <a11y-error></a11y-error>
        </a11y-input>
        <button type="submit">Send</button>
      </form>`,
    );
    const input = page.getByLabel('Email');
    expect(await hostMatches(page, 'a11y-input', ':invalid')).toBe(true);
    expect(await page.evaluate(() => document.querySelector('form')!.checkValidity())).toBe(false);

    await page.getByRole('button', { name: 'Send' }).click();
    expect(await submits(page)).toEqual([]);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('a11y-error')).toHaveText('Enter your email');
    await expect(input).toBeFocused();

    await input.fill('nope');
    await page.getByRole('button', { name: 'Send' }).click();
    expect(await submits(page)).toEqual([]);
    await expect(page.locator('a11y-error')).toHaveText('Enter an email like name@example.com');

    await input.fill('ada@example.com');
    expect(await hostMatches(page, 'a11y-input', ':invalid')).toBe(false);
    await page.getByRole('button', { name: 'Send' }).click();
    expect(await submits(page)).toEqual([{ email: ['ada@example.com'] }]); // the native control's value, once
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('a form reset brings an a11y-textarea back to its default value and hides its error', async ({ page }) => {
    await setUp(
      page,
      `<form>
        <a11y-textarea value-missing-message="Say something">
          <a11y-label>Message</a11y-label>
          <textarea name="message" required>Hello</textarea>
          <a11y-error></a11y-error>
        </a11y-textarea>
        <button type="submit">Send</button>
        <button type="reset">Reset</button>
      </form>`,
    );
    const textarea = page.getByLabel('Message');
    await textarea.fill('');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(textarea).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('a11y-error')).toHaveText('Say something');

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(textarea).toHaveValue('Hello');
    await expect(textarea).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('a11y-error')).toHaveText('');
    expect(await hostMatches(page, 'a11y-textarea', ':invalid')).toBe(false);
  });

  test('show-errors-on="submit": an emptied composer stays clean when left, a submit flags it, resetValidation() after an add clears it', async ({ page }) => {
    await setUp(
      page,
      `<form>
        <a11y-textarea show-errors-on="submit" value-missing-message="Write something first">
          <a11y-label>New note</a11y-label>
          <textarea name="note" required></textarea>
          <a11y-error></a11y-error>
        </a11y-textarea>
        <a11y-input><a11y-label>Elsewhere</a11y-label><input name="other"></a11y-input>
        <button type="submit">Add</button>
      </form>`,
    );
    const composer = page.getByLabel('New note');
    await composer.fill('Changed my mind');
    await composer.fill('');
    await page.getByLabel('Elsewhere').click();
    await expect(composer).not.toBeFocused();
    await expect(composer).not.toHaveAttribute('aria-invalid', 'true');
    expect(await hostMatches(page, 'a11y-textarea', ':state(user-invalid)')).toBe(false);
    expect(await hostMatches(page, 'a11y-textarea', ':invalid')).toBe(true);

    await page.getByRole('button', { name: 'Add' }).click();
    expect(await submits(page)).toEqual([]);
    await expect(composer).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('a11y-textarea a11y-error')).toHaveText('Write something first');
    await expect(composer).toBeFocused();

    await composer.fill('A note');
    await expect(composer).not.toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Add' }).click();
    expect(await submits(page)).toEqual([{ note: ['A note'], other: [''] }]);

    // What the app does after a successful add: clear the field, then reset its validation.
    await page.evaluate(() => {
      const host = document.querySelector('a11y-textarea') as HTMLElement & { setValue(v: string): void; resetValidation(): void };
      host.setValue('');
      host.resetValidation();
    });
    await composer.focus();
    await page.getByLabel('Elsewhere').click();
    await expect(composer).not.toHaveAttribute('aria-invalid', 'true');
    expect(await hostMatches(page, 'a11y-textarea', ':state(user-invalid)')).toBe(false);
    expect(await hostMatches(page, 'a11y-textarea', ':invalid')).toBe(true);
  });

  test('a required a11y-file-input blocks the submit until a file is chosen, then submits it once', async ({ page }) => {
    await setUp(
      page,
      `<form>
        <a11y-file-input>
          <a11y-label>Attachment</a11y-label>
          <input type="file" name="attachment" required>
          <a11y-error></a11y-error>
        </a11y-file-input>
        <button type="submit">Send</button>
      </form>`,
    );
    expect(await hostMatches(page, 'a11y-file-input', ':invalid')).toBe(true);
    await page.getByRole('button', { name: 'Send' }).click();
    expect(await submits(page)).toEqual([]);

    await page.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
    await expect(page.locator('.a11y-file-input__name')).toHaveText('notes.txt');
    expect(await hostMatches(page, 'a11y-file-input', ':invalid')).toBe(false);
    await page.getByRole('button', { name: 'Send' }).click();
    expect(await submits(page)).toEqual([{ attachment: ['notes.txt'] }]);
  });
});

test.describe('form fields in a fieldset that gets disabled, then enabled again', () => {
  const FIELDS = `<form><fieldset>
      <a11y-input value-missing-message="Enter your name">
        <a11y-label>Name</a11y-label>
        <input name="name" required>
        <a11y-error></a11y-error>
      </a11y-input>
      <a11y-file-input>
        <a11y-label>Files</a11y-label>
        <input type="file" name="files" multiple>
      </a11y-file-input>
    </fieldset>
    <button type="submit">Send</button>
    <input id="elsewhere" aria-label="Elsewhere">
  </form>`;

  const setFieldsetDisabled = (page: Page, disabled: boolean) =>
    page.evaluate((value) => {
      document.querySelector('fieldset')!.disabled = value;
    }, disabled);

  test('an error hides while its field is disabled and comes back once enabled', async ({ page }) => {
    await setUp(page, FIELDS);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('a11y-input a11y-error')).toHaveText('Enter your name');
    await page.locator('#elsewhere').focus(); // no blur when the fieldset gets disabled

    await setFieldsetDisabled(page, true);
    await expect(page.locator('a11y-input a11y-error')).toHaveText('');
    await expect(page.getByLabel('Name')).not.toHaveAttribute('aria-invalid', 'true');

    await setFieldsetDisabled(page, false);
    await expect(page.locator('a11y-input a11y-error')).toHaveText('Enter your name');
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(await hostMatches(page, 'a11y-input', ':invalid')).toBe(true);
  });

  test('a field blurred while disabled is invalid again once enabled', async ({ page }) => {
    await setUp(page, FIELDS);
    await page.getByRole('button', { name: 'Send' }).click(); // focuses the empty Name field
    await expect(page.getByLabel('Name')).toBeFocused();
    await setFieldsetDisabled(page, true); // blurs it: a disabled control counts as valid
    await page.evaluate(() => document.querySelector('input[name="name"]')!.dispatchEvent(new FocusEvent('blur'))); // in case the engine didn't
    await setFieldsetDisabled(page, false);
    await expect.poll(() => hostMatches(page, 'a11y-input', ':invalid')).toBe(true);
    expect(await page.evaluate(() => (document.querySelector('a11y-input') as HTMLElement & { validity: ValidityState }).validity.valid)).toBe(false);
  });

  test('the file list remove buttons work again once enabled, even after a re-sync while disabled', async ({ page }) => {
    await setUp(page, FIELDS);
    await page.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
    const remove = page.locator('.a11y-file-input__remove');
    await expect(remove).toBeEnabled();

    await setFieldsetDisabled(page, true);
    await expect(remove).toBeDisabled();
    // Changes inside re-sync it while disabled (two, apart: that reliably left the buttons stuck before).
    await page.evaluate(() => document.querySelector('a11y-file-input a11y-label')!.setAttribute('data-touched', ''));
    await page.waitForTimeout(50);
    await page.evaluate(() => document.querySelector('input[type="file"]')!.setAttribute('data-touched', ''));
    await page.waitForTimeout(50);

    await setFieldsetDisabled(page, false);
    await expect(remove).toBeEnabled();
    await remove.click();
    await expect(page.locator('.a11y-file-input__name')).toHaveCount(0);
  });
});

test('removing the input from its a11y-input no longer blocks the form', async ({ page }) => {
  await setUp(
    page,
    `<form><a11y-input value-missing-message="Enter your name"><a11y-label>Name</a11y-label><input name="name" required><a11y-error></a11y-error></a11y-input>
      <button type="submit">Send</button></form>`,
  );
  await page.getByRole('button', { name: 'Send' }).click(); // shows the error
  await expect(page.locator('a11y-error')).toHaveText('Enter your name');
  await page.getByLabel('Name').evaluate((input) => input.remove()); // e.g. a framework hiding a field that no longer applies
  await expect.poll(() => page.evaluate(() => document.querySelector('form')!.checkValidity())).toBe(true);
});
