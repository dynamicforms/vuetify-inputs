import { expect, type Page, test } from './test';

// Selects on /e2e/select-short-query whose fetchChoices answers an empty or short query at once with no choices: a pick
// clears the search text, and the select shows the picked choice's text, not its id.

const JURCEK = 'JURČEK GALE (53006)';
const MARTA = 'MARTA KRANJC (53008)';

const field = (page: Page, label: string) =>
  page.locator('.select-short-query .v-input.v-autocomplete', {
    has: page.getByText(label, { exact: true }),
  });
const textInput = (page: Page, label: string) => field(page, label).locator('input:not([type="hidden"])');
const option = (page: Page, text: string) => page.locator('.v-overlay-container').getByRole('option', { name: text });

// the page's server answers a long enough query after 500 ms, or at once with "Server answers at once"
const SERVERS = ['after 500 ms', 'at once'] as const;
type Server = (typeof SERVERS)[number];

async function openPage(page: Page, server: Server) {
  await page.goto('/e2e/select-short-query');
  await expect(field(page, 'Employees')).toBeVisible();
  if (server === 'at once') await page.getByRole('checkbox', { name: 'Server answers at once' }).check();
}

async function typeQuery(page: Page, label: string, query: string, expected: string) {
  await textInput(page, label).click();
  await page.keyboard.type(query);
  await expect(option(page, expected)).toBeVisible();
}

for (const server of SERVERS) {
  test.describe(`select whose fetch answers a short query at once, and a long one ${server}`, () => {
    test('a single select shows the text of an option picked with the mouse', async ({ page }) => {
      await openPage(page, server);

      await typeQuery(page, 'Employee', 'gal', JURCEK);
      await option(page, JURCEK).click();

      await expect(page.locator('.employee-value')).toHaveText('Employee value: 53006');
      await expect(field(page, 'Employee').locator('.v-chip')).toHaveText([JURCEK]);
    });

    for (const key of ['Enter', 'Tab']) {
      test(`a single select shows the text of an option picked with ${key}`, async ({ page }) => {
        await openPage(page, server);

        await typeQuery(page, 'Employee', 'gal', JURCEK);
        await page.keyboard.press(key);

        await expect(page.locator('.employee-value')).toHaveText('Employee value: 53006');
        await expect(field(page, 'Employee').locator('.v-chip')).toHaveText([JURCEK]);
      });
    }

    test('a multiple select shows the text of options picked with the mouse', async ({ page }) => {
      await openPage(page, server);

      await typeQuery(page, 'Employees', 'gal', JURCEK);
      await option(page, JURCEK).click();
      await expect(page.locator('.employees-value')).toHaveText('Employees value: [ 53006 ]');
      await page.keyboard.type('kra');
      await expect(option(page, MARTA)).toBeVisible();
      await option(page, MARTA).click();

      await expect(page.locator('.employees-value')).toHaveText('Employees value: [ 53006, 53008 ]');
      await expect(field(page, 'Employees').locator('.v-chip')).toHaveText([JURCEK, MARTA]);
    });

    test('a multiple select shows the text of options picked with Enter', async ({ page }) => {
      await openPage(page, server);

      await typeQuery(page, 'Employees', 'gal', JURCEK);
      await page.keyboard.press('Enter');
      await expect(page.locator('.employees-value')).toHaveText('Employees value: [ 53006 ]');
      await page.keyboard.type('kra');
      await expect(option(page, MARTA)).toBeVisible();
      await page.keyboard.press('Enter');

      await expect(page.locator('.employees-value')).toHaveText('Employees value: [ 53006, 53008 ]');
      await expect(field(page, 'Employees').locator('.v-chip')).toHaveText([JURCEK, MARTA]);
    });
  });
}
