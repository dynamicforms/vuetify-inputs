import { expect, type Page, test } from './test';

// Autofocused fields on /e2e/autofocus: a form shown on a click and a dialog with an activator, each with an
// autofocused field followed by another field.

const input = (page: Page, label: string) =>
  page.locator('.v-input', { has: page.getByText(label, { exact: true }) }).locator('input').first();

async function openPage(page: Page) {
  await page.goto('/e2e/autofocus');
  await page.waitForFunction(() => !!(document.querySelector('#app') as { __vue_app__?: unknown } | null)?.__vue_app__);
}

test.describe('autofocus', () => {
  test('a shown form focuses its autofocused field', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Show the form' }).click();

    await expect(input(page, 'Username')).toBeFocused();
    await page.keyboard.type('ana');
    await expect(input(page, 'Username')).toHaveValue('ana');
  });

  test('a field focused right after the form is shown keeps the focus and the typed text', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Show the form' }).click();
    const password = input(page, 'Password');
    await password.waitFor({ state: 'attached' });
    await password.focus();
    await page.keyboard.type('secret', { delay: 40 });

    await page.waitForTimeout(300);
    await expect(password).toBeFocused();
    await expect(password).toHaveValue('secret');
    await expect(input(page, 'Username')).toHaveValue('');
  });

  test('Tab right after the form is shown moves the focus on for good', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Show the form' }).click();
    await expect(input(page, 'Username')).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.type('secret', { delay: 40 });

    await page.waitForTimeout(300);
    await expect(input(page, 'Password')).toHaveValue('secret');
    await expect(input(page, 'Username')).toHaveValue('');
  });

  test('a dialog focuses its autofocused field once it has entered', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Open the dialog' }).click();

    await expect(input(page, 'Code')).toBeFocused();
    await page.waitForTimeout(300);
    await expect(input(page, 'Code')).toBeFocused();
    await page.keyboard.type('1234');
    await expect(input(page, 'Code')).toHaveValue('1234');
  });

  test('a dialog field clicked while the dialog enters keeps the focus and the typed text', async ({ page }) => {
    await openPage(page);
    await page.getByRole('button', { name: 'Open the dialog' }).click();
    await input(page, 'Note').click();
    await page.keyboard.type('later', { delay: 40 });

    await page.waitForTimeout(300);
    await expect(input(page, 'Note')).toBeFocused();
    await expect(input(page, 'Note')).toHaveValue('later');
    await expect(input(page, 'Code')).toHaveValue('');
  });
});
