import { expect, type Locator, type Page, test } from './test';

// Scenarios of a user working on the df-date-time fields of the docs page: picking, typing, editing and clearing, each
// checked again after the focus leaves the field (Tab, Shift+Tab, a click elsewhere) and after it returns.

test.use({ timezoneId: 'Europe/Ljubljana', locale: 'en-GB' });

const DATETIME = 'DateTime Example';
const DATE = 'Date Only Example';
const TIME = 'Time Only Example';
const MULTILINGUAL = 'Multilingual Date Picker';
const TIME_ZONE = 'Time zone';
const DATE_MODE = 'Date mode and dateInZone';

const card = (page: Page, title: string) =>
  page
    .locator('.v-card', {
      has: page.locator('.v-card-title', { hasText: title }),
    })
    .first();
const inputs = (page: Page, title: string) =>
  card(page, title).locator('.df-datetime-date input, .df-datetime-time input');
const boundValue = (page: Page, title: string) => card(page, title).locator('pre').last();
const messages = (page: Page, title: string) => card(page, title).locator('.v-messages');
const picker = (page: Page) => page.locator('.v-overlay-container .v-overlay--active');
const datePicker = (page: Page) => picker(page).locator('.v-date-picker');
const timePicker = (page: Page) => picker(page).locator('.v-time-picker');
const day = (page: Page, n: number) =>
  picker(page).locator('.v-date-picker-month__day:not(.v-date-picker-month__day--adjacent) button', {
    hasText: new RegExp(`^${n}$`),
  });
const clockNumber = (page: Page, n: number) =>
  picker(page)
    .locator('.v-time-picker-clock__item', { hasText: new RegExp(`^${n}$`) })
    .first();
const pickerButton = (page: Page, name: RegExp) => picker(page).getByRole('button', { name });

// a click on the page margin, away from every field and overlay
async function clickOutside(page: Page) {
  await page.mouse.click(5, 300);
}

// after the picker's open transition: a click during it can land outside the growing menu
async function openPicker(page: Page, input: Locator) {
  await input.click();
  await expect(picker(page)).toBeVisible();
  await page.waitForTimeout(400);
}

// the field shows `text` and the demo shows the bound value `value`, with no picker open
async function expectSettled(page: Page, title: string, text: string[], value: string) {
  await expect
    .poll(() => inputs(page, title).evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value)))
    .toEqual(text);
  await expect(boundValue(page, title)).toHaveText(value);
  await expect(picker(page)).toBeHidden();
}

// chooses `zone` in the time-zone select of a demo card and leaves the select with a click outside
async function chooseZone(page: Page, title: string, zone: string) {
  // until it renders in the browser, the select is a read-only text field
  await card(page, title).locator('.v-autocomplete .v-field').first().click();
  await page.locator('.v-overlay-container .v-list-item', { hasText: zone }).first().click();
  await clickOutside(page);
}

// Opens the docs page at 10 March 2026, 10:00 in Ljubljana: the date a field without a value starts from and the time
// it takes. A fixed clock keeps the menu of df-select from opening, so the time-zone demos run on the real clock.
async function openOnFixedDate({ page }: { page: Page }) {
  await page.clock.setFixedTime(new Date('2026-03-10T09:00:00Z'));
  await page.goto('/examples/df-datetime');
}

test.describe('date mode', () => {
  test.beforeEach(openOnFixedDate);

  test('a day picked with the mouse and OK stays after a click outside, Escape and Tab', async ({ page }) => {
    const input = inputs(page, DATE);
    await openPicker(page, input);
    await day(page, 20).click();
    await expect(boundValue(page, DATE)).toHaveText('2026-03-15');
    await expect(input).toBeFocused();

    await pickerButton(page, /ok/i).click();
    await expectSettled(page, DATE, ['20. 03. 26'], '2026-03-20');
    await expect(input).toBeFocused();

    await clickOutside(page);
    await expectSettled(page, DATE, ['20. 03. 26'], '2026-03-20');
    await expect(input).not.toBeFocused();

    await openPicker(page, input);
    await page.keyboard.press('Escape');
    await expectSettled(page, DATE, ['20. 03. 26'], '2026-03-20');
    await page.keyboard.press('Tab');
    await expect(card(page, DATE).getByRole('button', { name: 'Clear Select date' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expectSettled(page, DATE, ['20. 03. 26'], '2026-03-20');
  });

  test('a day clicked but not confirmed is dropped by a click outside and by Cancel', async ({ page }) => {
    const input = inputs(page, DATE);
    await openPicker(page, input);
    await day(page, 20).click();
    await clickOutside(page);
    await expectSettled(page, DATE, ['15. 03. 26'], '2026-03-15');

    await openPicker(page, input);
    await day(page, 21).click();
    await pickerButton(page, /cancel/i).click();
    await expectSettled(page, DATE, ['15. 03. 26'], '2026-03-15');
    await expect(input).toBeFocused();
  });

  test('a double-click on a day writes it and it stays after a click outside', async ({ page }) => {
    await openPicker(page, inputs(page, DATE));
    await day(page, 22).dblclick();
    await expectSettled(page, DATE, ['22. 03. 26'], '2026-03-22');
    await clickOutside(page);
    await expectSettled(page, DATE, ['22. 03. 26'], '2026-03-22');
  });

  test('a month chosen in the month view and a day confirmed with OK stay after a click outside', async ({ page }) => {
    await openPicker(page, inputs(page, DATE));
    await picker(page)
      .locator('.v-date-picker-controls__only-month-btn, .v-date-picker-controls__month-btn')
      .first()
      .click();
    await picker(page).locator('button', { hasText: /^Jun/ }).first().click();
    // a click right after the view changes is not taken as a confirmation
    await page.waitForTimeout(700);
    await day(page, 10).click();
    await pickerButton(page, /ok/i).click();
    await clickOutside(page);
    await expectSettled(page, DATE, ['10. 06. 26'], '2026-06-10');
  });

  test('typed dates are read on Tab and on Enter and stay after Shift+Tab and a click outside', async ({ page }) => {
    const input = inputs(page, DATE);
    await input.click();
    await page.keyboard.type('1206');
    await expect(input).toHaveValue('1206');
    await expect(picker(page)).toBeHidden();
    await expect(boundValue(page, DATE)).toHaveText('2026-03-15');

    await page.keyboard.press('Tab');
    await expectSettled(page, DATE, ['12. 06. 26'], '2026-06-12');

    await page.keyboard.press('Shift+Tab');
    await expect(input).toBeFocused();
    await expectSettled(page, DATE, ['12. 06. 26'], '2026-06-12');

    await page.keyboard.type('3.4.2027');
    await page.keyboard.press('Enter');
    await expectSettled(page, DATE, ['3. 04. 27'], '2027-04-03');
    await expect(input).toBeFocused();

    await clickOutside(page);
    await expectSettled(page, DATE, ['3. 04. 27'], '2027-04-03');
  });

  test('editing part of the shown date writes the edited date when the field is left', async ({ page }) => {
    await inputs(page, DATE).click();
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('28');
    await expect(boundValue(page, DATE)).toHaveText('2026-03-15');

    await clickOutside(page);
    await expectSettled(page, DATE, ['15. 03. 28'], '2028-03-15');
  });

  test('text that is not a date keeps the value and shows an error until a date is typed', async ({ page }) => {
    const input = inputs(page, DATE);
    await input.click();
    await page.keyboard.type('abc');
    await page.keyboard.press('Tab');
    await expectSettled(page, DATE, ['abc'], '2026-03-15');
    await expect(messages(page, DATE)).toContainText('Not a valid date.');

    await clickOutside(page);
    await expect(input).toHaveValue('abc');
    await expect(messages(page, DATE)).toContainText('Not a valid date.');

    await input.click();
    await page.keyboard.type('31.2.');
    await clickOutside(page);
    await expectSettled(page, DATE, ['31.2.'], '2026-03-15');
    await expect(messages(page, DATE)).toContainText('Not a valid date.');

    await input.click();
    await page.keyboard.type('5.4.2026');
    await clickOutside(page);
    await expectSettled(page, DATE, ['5. 04. 26'], '2026-04-05');
    await expect(messages(page, DATE)).not.toContainText('Not a valid date.');
  });

  test('deleting the text clears the value, also after a click outside', async ({ page }) => {
    const input = inputs(page, DATE);
    await input.click();
    await page.keyboard.press('Delete');
    await expect(boundValue(page, DATE)).toHaveText('2026-03-15');
    await page.keyboard.press('Tab');
    await expectSettled(page, DATE, [''], 'null');

    await clickOutside(page);
    await expectSettled(page, DATE, [''], 'null');
  });

  test('the clear button clears the value and leaves the focus in the field', async ({ page }) => {
    const input = inputs(page, DATE);
    await card(page, DATE).locator('.v-field').first().hover();
    await card(page, DATE).getByRole('button', { name: 'Clear Select date' }).click();
    await expectSettled(page, DATE, [''], 'null');
    await expect(input).toBeFocused();

    await clickOutside(page);
    await expectSettled(page, DATE, [''], 'null');

    // a step in the picker of a field without a value starts from today
    await openPicker(page, input);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await clickOutside(page);
    await expectSettled(page, DATE, ['11. 03. 26'], '2026-03-11');
  });

  test('space opens the picker and the arrow keys and Enter write the day', async ({ page }) => {
    const input = inputs(page, DATE);
    await input.click();
    await page.keyboard.press('Escape');
    await expect(picker(page)).toBeHidden();
    await page.keyboard.press(' ');
    await expect(datePicker(page)).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expectSettled(page, DATE, ['22. 03. 26'], '2026-03-22');

    await page.keyboard.press('Shift+Tab');
    await expect(input).not.toBeFocused();
    await expectSettled(page, DATE, ['22. 03. 26'], '2026-03-22');
  });
});

test.describe('datetime mode', () => {
  test.beforeEach(openOnFixedDate);

  test('a date and a time typed with Tab between them stay after a click outside and a later edit', async ({
    page,
  }) => {
    const [date, time] = [inputs(page, DATETIME).nth(0), inputs(page, DATETIME).nth(1)];
    await date.click();
    await expect(datePicker(page)).toBeVisible();
    await page.keyboard.type('120627');
    await page.keyboard.press('Tab');
    await expect(time).toBeFocused();
    await expectSettled(page, DATETIME, ['12. 06. 27', '10:00'], '2027-06-12T10:00:00+02:00');

    await page.keyboard.type('1843');
    await page.keyboard.press('Tab');
    await expect(
      card(page, DATETIME).getByRole('button', {
        name: 'Clear Select date and time',
      }),
    ).toBeFocused();
    await expectSettled(page, DATETIME, ['12. 06. 27', '18:43'], '2027-06-12T18:43:00+02:00');

    await clickOutside(page);
    await expectSettled(page, DATETIME, ['12. 06. 27', '18:43'], '2027-06-12T18:43:00+02:00');

    await time.click();
    await expect(timePicker(page)).toBeVisible();
    await page.keyboard.type('9 30');
    await page.keyboard.press('Shift+Tab');
    await expect(date).toBeFocused();
    await expectSettled(page, DATETIME, ['12. 06. 27', '09:30'], '2027-06-12T09:30:00+02:00');

    await clickOutside(page);
    await expectSettled(page, DATETIME, ['12. 06. 27', '09:30'], '2027-06-12T09:30:00+02:00');
  });

  test('a date and a time picked in the pickers stay after a click outside', async ({ page }) => {
    const [date, time] = [inputs(page, DATETIME).nth(0), inputs(page, DATETIME).nth(1)];
    await openPicker(page, date);
    await day(page, 20).click();
    await pickerButton(page, /ok/i).click();
    await expectSettled(page, DATETIME, ['20. 03. 26', '10:00'], '2026-03-20T10:00:00+01:00');

    await openPicker(page, time);
    await expect(timePicker(page)).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expectSettled(page, DATETIME, ['20. 03. 26', '12:01'], '2026-03-20T12:01:00+01:00');
    await expect(time).toBeFocused();

    await clickOutside(page);
    await expectSettled(page, DATETIME, ['20. 03. 26', '12:01'], '2026-03-20T12:01:00+01:00');

    // moving from the open date picker to the time closes the date picker and opens the time picker
    await openPicker(page, date);
    await time.click();
    await expect(timePicker(page)).toBeVisible();
    await expect(datePicker(page)).toBeHidden();
    await clickOutside(page);
    await expectSettled(page, DATETIME, ['20. 03. 26', '12:01'], '2026-03-20T12:01:00+01:00');
  });

  test('a required value emptied from the date text clears both parts and shows the error', async ({ page }) => {
    const date = inputs(page, DATETIME).nth(0);
    await date.click();
    await page.keyboard.type('1.1.2027');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expectSettled(page, DATETIME, ['1. 01. 27', '10:00'], '2027-01-01T10:00:00+01:00');
    await expect(messages(page, DATETIME)).not.toContainText('Please enter a value');

    await date.click();
    await page.keyboard.press('Backspace');
    await clickOutside(page);
    await expectSettled(page, DATETIME, ['', ''], 'null');
    await expect(messages(page, DATETIME)).toContainText('Please enter a value');
  });

  test('a time that is not read shows an error until a time is typed', async ({ page }) => {
    const time = inputs(page, DATETIME).nth(1);
    await time.click();
    await page.keyboard.type('2561');
    await clickOutside(page);
    await expectSettled(page, DATETIME, ['', '2561'], 'null');
    await expect(messages(page, DATETIME)).toContainText('Not a valid time.');

    await time.click();
    await page.keyboard.type('7pm');
    await page.keyboard.press('Enter');
    await expectSettled(page, DATETIME, ['10. 03. 26', '19:00'], '2026-03-10T19:00:00+01:00');
    await expect(messages(page, DATETIME)).not.toContainText('Not a valid time.');

    await clickOutside(page);
    await expectSettled(page, DATETIME, ['10. 03. 26', '19:00'], '2026-03-10T19:00:00+01:00');
  });

  test('a disabled field opens no picker; enabled again it takes a value set from outside', async ({ page }) => {
    await card(page, DATETIME).getByRole('button', { name: 'Disable field' }).click();
    await inputs(page, DATETIME).nth(0).click({ force: true });
    await expect(picker(page)).toBeHidden();
    await expectSettled(page, DATETIME, ['', ''], 'null');

    await card(page, DATETIME).getByRole('button', { name: 'Enable field' }).click();
    await card(page, DATETIME).getByRole('button', { name: 'Reset field' }).click();
    await clickOutside(page);
    await expectSettled(page, DATETIME, ['10. 03. 26', '10:00'], '2026-03-10T09:00:00.000Z');
  });

  test('a value typed in the US locale is shown in the Japanese locale after switching', async ({ page }) => {
    await card(page, MULTILINGUAL)
      .getByRole('button', { name: /U\.S\. English/ })
      .click();
    await expectSettled(page, MULTILINGUAL, ['03/15/2026', '9:30 AM'], '2026-03-15T09:30:00');

    await inputs(page, MULTILINGUAL).nth(0).click();
    await page.keyboard.type('06/12/2027');
    await page.keyboard.press('Tab');
    await page.keyboard.type('1:05 pm');
    await clickOutside(page);
    await expectSettled(page, MULTILINGUAL, ['06/12/2027', '1:05 PM'], '2027-06-12T13:05:00+02:00');

    await card(page, MULTILINGUAL)
      .getByRole('button', { name: /日本語/ })
      .click();
    await expectSettled(page, MULTILINGUAL, ['2027/06/12', '13:05'], '2027-06-12T13:05:00+02:00');
  });
});

test.describe('time mode', () => {
  test.beforeEach(openOnFixedDate);

  test('a typed time stays after Tab, Shift+Tab, a picker closed with Escape and a click outside', async ({ page }) => {
    const input = inputs(page, TIME);
    await input.click();
    await page.keyboard.type('930pm');
    await page.keyboard.press('Tab');
    await expectSettled(page, TIME, ['21:30'], '21:30:00');

    await page.keyboard.press('Shift+Tab');
    await expect(input).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(timePicker(page)).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Escape');
    await expectSettled(page, TIME, ['21:30'], '21:30:00');

    await clickOutside(page);
    await expectSettled(page, TIME, ['21:30'], '21:30:00');
  });

  test('an hour clicked on the clock is written by OK and dropped by a click outside', async ({ page }) => {
    const input = inputs(page, TIME);
    await openPicker(page, input);
    await clockNumber(page, 3).click();
    await pickerButton(page, /ok/i).click();
    await expectSettled(page, TIME, ['03:30'], '03:30:00');
    await clickOutside(page);
    await expectSettled(page, TIME, ['03:30'], '03:30:00');

    await openPicker(page, input);
    await clockNumber(page, 5).click();
    await clickOutside(page);
    await expectSettled(page, TIME, ['03:30'], '03:30:00');
  });

  test('a time that does not exist shows an error until the shown time is typed again', async ({ page }) => {
    const input = inputs(page, TIME);
    await input.click();
    await page.keyboard.type('24:00');
    await clickOutside(page);
    await expectSettled(page, TIME, ['24:00'], '09:30:00');
    await expect(messages(page, TIME)).toContainText('Not a valid time.');

    await input.click();
    await page.keyboard.type('09:30:00');
    await clickOutside(page);
    await expectSettled(page, TIME, ['09:30'], '09:30:00');
    await expect(messages(page, TIME)).not.toContainText('Not a valid time.');
  });
});

test.describe('time zones', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/examples/df-datetime');
  });

  // Finding: under Vuetify 4 a df-select loses its selection on blur, so the chosen zone falls back to the browser's
  // as soon as the user moves on to the date-time field.
  test('in America/New_York the value is shown and written in New York time', async ({ page }) => {
    test.fail();
    await chooseZone(page, TIME_ZONE, 'America/New_York');
    await expect(card(page, TIME_ZONE).locator('.v-autocomplete').first()).toContainText('America/New_York');
    await expectSettled(page, TIME_ZONE, ['2026-07-15', '17:30'], '2026-07-15T23:30:00+02:00');

    await inputs(page, TIME_ZONE).nth(1).click();
    await page.keyboard.type('1000');
    await clickOutside(page);
    await expectSettled(page, TIME_ZONE, ['2026-07-15', '10:00'], '2026-07-15T10:00:00-04:00');

    await card(page, TIME_ZONE).getByRole('button', { name: 'Reset value' }).click();
    await expectSettled(page, TIME_ZONE, ['2026-07-15', '17:30'], '2026-07-15T23:30:00+02:00');
  });

  // Finding: df-select loses its selection on blur under Vuetify 4 (see above).
  test("with 'wall' a typed date is written without an offset", async ({ page }) => {
    test.fail();
    await chooseZone(page, TIME_ZONE, "'wall'");
    await expect(card(page, TIME_ZONE).locator('.v-autocomplete').first()).toContainText("'wall'");
    await expectSettled(page, TIME_ZONE, ['2026-07-15', '23:30'], '2026-07-15T23:30:00+02:00');

    await inputs(page, TIME_ZONE).nth(0).click();
    await page.keyboard.type('0815');
    await page.keyboard.press('Tab');
    await clickOutside(page);
    await expectSettled(page, TIME_ZONE, ['2026-08-15', '23:30'], '2026-08-15T23:30:00');
  });

  test('without a zone the value is shown and written in the browser zone', async ({ page }) => {
    const time = inputs(page, TIME_ZONE).nth(1);
    await expect(card(page, TIME_ZONE).locator('.v-autocomplete').first()).toBeVisible();
    await expectSettled(page, TIME_ZONE, ['2026-07-15', '23:30'], '2026-07-15T23:30:00+02:00');
    await time.click();
    await page.keyboard.type('0800');
    await page.keyboard.press('Shift+Tab');
    await clickOutside(page);
    await expectSettled(page, TIME_ZONE, ['2026-07-15', '08:00'], '2026-07-15T08:00:00+02:00');
  });

  // Finding: df-select loses its selection on blur under Vuetify 4 (see above).
  test("dateInZone's date in the chosen zone stays after a click outside", async ({ page }) => {
    test.fail();
    await chooseZone(page, DATE_MODE, 'Pacific/Kiritimati');
    await expect(card(page, DATE_MODE).locator('.v-autocomplete').first()).toContainText('Pacific/Kiritimati');
    await expectSettled(page, DATE_MODE, ['2026-07-15', '2026-07-16'], '2026-07-16');
  });
});
