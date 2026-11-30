import { expect, type Locator, type Page, test, menuEntered } from './test';

import { demo as ajaxDemo, FETCH } from './df-select-ajax-demo';

// A choice picked with a click stays chosen, and stays in the bound value, after a click outside the field.

const menu = (page: Page) => page.locator('.v-overlay-container');
const selectNamed = (scope: Locator, label: string) =>
  scope.locator('.v-input', { has: scope.page().getByText(label, { exact: true }) }).first();
const chips = (select: Locator) => select.locator('.v-chip');
const hiddenValues = (select: Locator) =>
  select.locator('input[type="hidden"]').evaluateAll((inputs) => inputs.map((el) => (el as HTMLInputElement).value));

// opens the menu with a click on the field and clicks the option; the select must be rendered in the browser
async function pick(page: Page, select: Locator, option: string | RegExp) {
  await expect(select).toHaveClass(/v-autocomplete|v-combobox/);
  await select.locator('.v-field').click();
  await menuEntered(page);
  await menu(page).getByRole('option', { name: option, exact: true }).click(FETCH);
}

async function clickOutside(page: Page) {
  await page.mouse.click(2, 2);
  await expect(page.locator('.v-field--focused')).toHaveCount(0);
}

test('df-input-group: a single select without null keeps the picked density', async ({ page }) => {
  await page.goto('/examples/df-input-group');
  const card = page.locator('.demo-container').first();
  const density = selectNamed(card, 'Density');

  await pick(page, density, 'compact');
  await clickOutside(page);

  await expect(chips(density)).toHaveText(['compact']);
  expect(await hiddenValues(density)).toEqual(['compact']);
  await expect(selectNamed(card, 'Course')).toHaveClass(/v-input--density-compact/);
});

test('df-datetime: the time zone select keeps the picked zone', async ({ page }) => {
  await page.goto('/examples/df-datetime');
  const card = page.locator('.demo-container', { has: page.getByText('Time zone', { exact: true }) });
  const zone = selectNamed(card, 'timeZone');

  await pick(page, zone, 'UTC');
  await clickOutside(page);

  await expect(chips(zone)).toHaveText(['UTC']);
  expect(await hiddenValues(zone)).toEqual(['UTC']);
});

test('df-select: a single select with null keeps the picked country', async ({ page }) => {
  await page.goto('/examples/df-select');
  const card = page.locator('.demo-container', { has: page.getByText('Person Form') });
  const country = selectNamed(card, 'Country');

  await expect(country).toHaveClass(/v-autocomplete/);
  await country.locator('.v-field').click();
  await page.keyboard.type('Austr');
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Austria' }).click();
  await clickOutside(page);

  await expect(chips(country)).toHaveText(['Austria']);
  await expect(card.locator('.demo-output')).toContainText('"country": "at"');
});

test('df-select: a multiple select keeps the picked fruits', async ({ page }) => {
  await page.goto('/examples/df-select');
  const card = page.locator('.demo-container').first();
  const fruits = selectNamed(card, 'Choose your fruit');

  await pick(page, fruits, 'Banana');
  await clickOutside(page);

  await expect(chips(fruits)).toHaveText(['Banana', 'Cherry']);
  await expect(card).toContainText(/Selected value:\s*\[\s*"cherry",\s*"banana"\s*\]/);
});

for (const multiple of [false, true]) {
  for (const allowNull of [true, false]) {
    for (const allowTags of [false, true]) {
      const variant = `multiple ${multiple}, allowNull ${allowNull}, allowTags ${allowTags}`;
      test(`df-select with fetchChoices (${variant}) keeps the picked language`, async ({ page }) => {
        await page.goto('/examples/df-select');
        const card = ajaxDemo(page);
        const languages = selectNamed(card, 'Programming languages');
        await expect(languages).toHaveClass(/v-autocomplete/);
        const toggle = async (name: string, on: boolean) => {
          const checkbox = card.getByRole('checkbox', { name });
          if ((await checkbox.isChecked()) !== on) await checkbox.click();
        };
        await toggle('Multiple choice', multiple);
        await toggle('Allow null', allowNull);
        await toggle('Allow new value entry', allowTags);
        await expect(languages).toHaveClass(allowTags ? /v-combobox/ : /v-autocomplete/);

        await pick(page, languages, /Python\W+Dynamically typed/);
        await clickOutside(page);

        await expect(chips(languages)).toHaveText([/Python/]);
        await expect(card).toContainText(multiple ? /Selected value:\s*\[\s*"py"\s*\]/ : /Selected value:\s*py\s*$/);
      });
    }
  }
}
