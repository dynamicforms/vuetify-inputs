import { expect, type Locator, type Page, test } from './test';

import { openFileChooser } from './helpers';

// A user fills in the registration form on /e2e/form-journey, which holds every component of the library, with the
// mouse and the keyboard only: the value the form submits is the one the user entered, and leaving a field (Tab,
// Shift+Tab, a click elsewhere) changes nothing.

test.use({ timezoneId: 'Europe/Ljubljana', locale: 'en-GB', viewport: { width: 1400, height: 1000 } });

// a valid, decodable 1x1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const form = (page: Page) => page.locator('.form-journey');
const field = (page: Page, label: string) =>
  form(page).locator('.v-input', { has: page.getByText(label, { exact: true }) }).first();
const textInput = (page: Page, label: string) =>
  field(page, label).locator('input:not([type="hidden"]), textarea').first();
const dateTimeInput = (page: Page, name: string) => form(page).locator(`input[aria-label="${name}"]`);
const chips = (page: Page, label: string) => field(page, label).locator('.v-chip');
const menu = (page: Page) => page.locator('.v-overlay-container .v-overlay--active');
// the messages under the field; a hint shown next to an error is in the same message, for screen readers only
const errorsOf = (page: Page, label: string) =>
  field(page, label).locator(':scope > .v-input__details .v-messages__message');

async function currentValue(page: Page) {
  return JSON.parse((await form(page).locator('.journey-value').textContent()) ?? 'null');
}

// the bound value of the whole form; polled, as a write reaches the output on the next render
async function expectValue(page: Page, expected: Record<string, unknown>) {
  await expect.poll(() => currentValue(page)).toEqual(expected);
}

// presses `key` until `target` has the focus, as a user does past clear buttons and toolbars
async function tabTo(page: Page, target: Locator, key: 'Tab' | 'Shift+Tab' = 'Tab') {
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

// a click on the page heading, outside every field and overlay
async function clickOutside(page: Page) {
  await page.getByRole('heading', { name: 'Form journey', level: 1 }).click();
  await expect(form(page).locator('.v-field--focused')).toHaveCount(0);
  await expect(menu(page)).toHaveCount(0);
}

async function expectError(page: Page, label: string, message: string) {
  await expect(field(page, label)).toHaveClass(/v-input--error/);
  await expect(errorsOf(page, label)).toHaveText([new RegExp(`^${message}`)]);
}

async function expectNoError(page: Page, label: string) {
  await expect(field(page, label)).not.toHaveClass(/v-input--error/);
}

test('a user fills in, corrects and submits a form with every component', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/e2e/form-journey');
  await expect(field(page, 'Country')).toHaveClass(/v-autocomplete/);

  const expected: Record<string, unknown> = await currentValue(page);
  expect(expected).toMatchObject({ name: '', email: '', age: null, fee: 10, country: null, languages: [] });

  // nothing is touched yet: no field shows an error, although several are invalid
  await expect(form(page).locator('.v-input--error')).toHaveCount(0);
  await expect(form(page).getByRole('button', { name: 'Register' })).toBeDisabled();

  // name, then a mistyped email: its error shows once the user leaves it, not while typing
  await textInput(page, 'Full name').click();
  await page.keyboard.type('Ana Novak');
  await page.keyboard.press('Tab');
  await expect(textInput(page, 'Email')).toBeFocused();
  await page.keyboard.type('ana.novak@example');
  await expectNoError(page, 'Email');
  await page.keyboard.press('Tab');
  await expectError(page, 'Email', 'Please enter a valid email address');
  await expectNoError(page, 'Full name');
  Object.assign(expected, { name: 'Ana Novak', email: 'ana.novak@example' });

  // an age out of range
  await expect(textInput(page, 'Age')).toBeFocused();
  await page.keyboard.type('12');
  await page.keyboard.press('Tab');
  await expectError(page, 'Age', 'Value must be between 18 and 120');
  expected.age = 12;

  // the donation replaces its default and shows two decimals after Tab
  await expect(textInput(page, 'Donation')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('25.5');
  await page.keyboard.press('Tab');
  await expect(textInput(page, 'Donation')).toHaveValue('25.50');
  expected.fee = 25.5;

  // two lines of bio
  await expect(textInput(page, 'Short bio')).toBeFocused();
  await page.keyboard.type('Backend developer.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Likes Vue.');
  await page.keyboard.press('Tab');
  expected.bio = 'Backend developer.\nLikes Vue.';
  await expectValue(page, expected);

  // country: typed to filter, picked with a click, left with Tab
  await expect(textInput(page, 'Country')).toBeFocused();
  await page.keyboard.type('Slo');
  await menu(page).getByRole('option', { name: 'Slovenia' }).click();
  await tabTo(page, textInput(page, 'Languages'));
  await expect(chips(page, 'Country')).toHaveText(['Slovenia']);
  await expectNoError(page, 'Country');
  expected.country = 'si';
  await expectValue(page, expected);

  // languages: one picked with the keyboard, one with the mouse, the menu closed with Escape
  await page.keyboard.type('Eng');
  await expect(menu(page).getByRole('option', { name: 'English' })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await menu(page).getByRole('option', { name: 'German' }).click();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(chips(page, 'Languages')).toHaveText(['English', 'German']);
  expected.languages = ['en', 'de'];
  await expectValue(page, expected);

  // track: choices fetched from the server as the user types
  await tabTo(page, textInput(page, 'Track'));
  await page.keyboard.type('Dat');
  await menu(page).getByRole('option', { name: 'Data' }).click();
  await tabTo(page, dateTimeInput(page, 'Arrival Date'));
  await expect(chips(page, 'Track')).toHaveText(['Data']);
  expected.track = 'data';
  await expectValue(page, expected);

  // date, time and date with time, typed
  await page.keyboard.type('15/06/2027');
  await page.keyboard.press('Tab');
  await expect(dateTimeInput(page, 'Talk time Time')).toBeFocused();
  await page.keyboard.type('14:30');
  await page.keyboard.press('Tab');
  await expect(dateTimeInput(page, 'Dinner Date')).toBeFocused();
  await page.keyboard.type('16/06/2027');
  await page.keyboard.press('Tab');
  await expect(dateTimeInput(page, 'Dinner Time')).toBeFocused();
  await page.keyboard.type('19:45');
  await page.keyboard.press('Tab');
  await expect(menu(page)).toHaveCount(0);
  Object.assign(expected, { arrival: '2027-06-15', talkTime: '14:30:00', dinner: '2027-06-16T19:45:00+02:00' });
  await expectValue(page, expected);
  const shownDates = [
    await dateTimeInput(page, 'Arrival Date').inputValue(),
    await dateTimeInput(page, 'Talk time Time').inputValue(),
    await dateTimeInput(page, 'Dinner Date').inputValue(),
    await dateTimeInput(page, 'Dinner Time').inputValue(),
  ];

  // days: Monday ticked and unticked again shows the group's error; Tuesday ticked clears it
  const mon = form(page).getByRole('checkbox', { name: 'Mon' });
  const tue = form(page).getByRole('checkbox', { name: 'Tue' });
  await tabTo(page, mon);
  await page.keyboard.press('Space');
  await expect(mon).toBeChecked();
  await page.keyboard.press('Space');
  await expect(mon).not.toBeChecked();
  await page.keyboard.press('Tab');
  await expect(tue).toBeFocused();
  await expectError(page, 'Days attending', 'Choose at least one day');
  await page.keyboard.press('Space');
  await expect(tue).toBeChecked();
  await expectNoError(page, 'Days attending');
  expected.days = { Mon: false, Tue: true, Wed: false };

  // the newsletter
  const newsletter = form(page).getByRole('checkbox', { name: 'Send me the newsletter' });
  await tabTo(page, newsletter);
  await page.keyboard.press('Space');
  await expect(newsletter).toBeChecked();
  expected.newsletter = true;
  await expectValue(page, expected);

  // badge colour typed over the default
  await page.keyboard.press('Tab');
  await expect(textInput(page, 'Badge colour')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('#FF5722');
  await page.keyboard.press('Tab');
  await expect(menu(page)).toHaveCount(0);
  await expect(textInput(page, 'Badge colour')).toHaveValue('#FF5722');
  expected.badgeColor = '#FF5722';
  await expectValue(page, expected);

  // a CV and a photo, picked in the file chooser
  const cvChooser = await openFileChooser(page, '.form-journey .df-input-wrapper:has(.v-file-input)');
  await cvChooser.setFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 cv') });
  await expect(field(page, 'CV')).toContainText('cv.pdf');
  expected.cv = 'files/cv.pdf';
  await expectValue(page, expected);
  const photoChooser = await openFileChooser(page, '.form-journey .df-image-placeholder');
  await photoChooser.setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await expect(form(page).locator('.df-image-preview img')).toBeVisible();
  expected.photo = 'images/photo.png';
  await expectValue(page, expected);

  // notes: a sentence appended at the end of the existing text
  await form(page).locator('.ProseMirror').click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' No nuts.');
  await clickOutside(page);
  expected.notes = '<p>Vegetarian meals, please. No nuts.</p>';
  await expectValue(page, expected);

  // the user goes back and corrects the email and the age
  await textInput(page, 'Email').click();
  await page.keyboard.press('End');
  await page.keyboard.type('.com');
  await page.keyboard.press('Tab');
  await expectNoError(page, 'Email');
  await expect(textInput(page, 'Age')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('34');
  await page.keyboard.press('Shift+Tab');
  await expectNoError(page, 'Age');
  Object.assign(expected, { email: 'ana.novak@example.com', age: 34 });
  await expectValue(page, expected);

  // and changes their mind: Croatia instead of Slovenia, Slovenian instead of German
  await clickOutside(page);
  await field(page, 'Country').locator('.v-field').click();
  await page.keyboard.type('Cro');
  await menu(page).getByRole('option', { name: 'Croatia' }).click();
  await clickOutside(page);
  await expect(chips(page, 'Country')).toHaveText(['Croatia']);
  expected.country = 'hr';
  await field(page, 'Languages').locator('.v-field').click();
  await menu(page).getByRole('option', { name: 'German' }).click();
  await menu(page).getByRole('option', { name: 'Slovenian' }).click();
  await clickOutside(page);
  await expect(chips(page, 'Languages')).toHaveText(['English', 'Slovenian']);
  expected.languages = ['en', 'sl'];
  await expectValue(page, expected);

  // walking back through the whole form with Shift+Tab and leaving it changes nothing
  await form(page).locator('.ProseMirror').click();
  await tabTo(page, textInput(page, 'Full name'), 'Shift+Tab');
  await clickOutside(page);
  await expectValue(page, expected);
  await expect(chips(page, 'Country')).toHaveText(['Croatia']);
  await expect(chips(page, 'Languages')).toHaveText(['English', 'Slovenian']);
  await expect(chips(page, 'Track')).toHaveText(['Data']);
  await expect(dateTimeInput(page, 'Arrival Date')).toHaveValue(shownDates[0]);
  await expect(dateTimeInput(page, 'Talk time Time')).toHaveValue(shownDates[1]);
  await expect(dateTimeInput(page, 'Dinner Date')).toHaveValue(shownDates[2]);
  await expect(dateTimeInput(page, 'Dinner Time')).toHaveValue(shownDates[3]);
  await expect(textInput(page, 'Donation')).toHaveValue('25.50');
  await expect(textInput(page, 'Badge colour')).toHaveValue('#FF5722');
  await expect(form(page).locator('.v-input--error')).toHaveCount(0);

  // submit
  const register = form(page).getByRole('button', { name: 'Register' });
  await expect(register).toBeEnabled();
  await register.click();
  await expect
    .poll(async () => JSON.parse((await form(page).locator('.journey-submitted').textContent()) ?? 'null'))
    .toEqual(expected);
  expect(pageErrors).toEqual([]);
});
