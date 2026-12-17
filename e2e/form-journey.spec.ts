import { expect, type Locator, type Page, test, menuEntered } from './test';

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

const NOTES = '<p>Vegetarian meals, please.</p><ul><li><p>No nuts</p></li></ul>';

const form = (page: Page) => page.locator('.form-journey');
const field = (page: Page, label: string) =>
  form(page).locator('.v-input', { has: page.getByText(label, { exact: true }) }).first();
const textInput = (page: Page, label: string) =>
  field(page, label).locator('input:not([type="hidden"]), textarea').first();
const dateTimeInput = (page: Page, name: string) => form(page).locator(`input[aria-label="${name}"]`);
const chips = (page: Page, label: string) => field(page, label).locator('.v-chip');
const clearButton = (page: Page, label: string) =>
  form(page).getByRole('button', { name: `Clear ${label}`, exact: true });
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

// presses `key` once per stop and checks that each press moves the focus to that stop
async function tabThrough(page: Page, stops: Locator[], key: 'Tab' | 'Shift+Tab' = 'Tab') {
  for (const stop of stops) {
    await page.keyboard.press(key);
    await expect(stop).toBeFocused();
  }
}

// every focus stop of the filled-in form from the RTF toolbar's last button back to the first field: chip remove
// buttons precede their select's input, clear buttons follow the field's input
function backwardStops(page: Page): Locator[] {
  const button = (name: string) => form(page).getByRole('button', { name, exact: true });
  const checkbox = (name: string) => form(page).getByRole('checkbox', { name, exact: true });
  return [
    ...[
      'Numbered list',
      'Bulleted list',
      'Justify',
      'Align right',
      'Align centre',
      'Align left',
      'Block quote',
      'Table',
      'Insert media',
      'Image',
      'Link',
      'Horizontal line',
      'Italic',
      'Bold',
      'Style',
      'Paragraph',
      'Select all',
      'Undo',
      'Paste image from clipboard',
    ].map(button),
    form(page).locator('.df-image-native-input'),
    clearButton(page, 'CV'),
    field(page, 'CV').locator('input[type="file"]'),
    textInput(page, 'Badge colour'),
    checkbox('Send me the newsletter'),
    checkbox('Wed'),
    checkbox('Tue'),
    checkbox('Mon'),
    clearButton(page, 'Dinner'),
    dateTimeInput(page, 'Dinner Time'),
    dateTimeInput(page, 'Dinner Date'),
    clearButton(page, 'Talk time'),
    dateTimeInput(page, 'Talk time Time'),
    clearButton(page, 'Arrival'),
    dateTimeInput(page, 'Arrival Date'),
    textInput(page, 'Topics'),
    button('Remove Accessibility'),
    button('Remove Vue'),
    textInput(page, 'Ticket'),
    clearButton(page, 'Track'),
    textInput(page, 'Track'),
    clearButton(page, 'Languages'),
    textInput(page, 'Languages'),
    button('Remove Slovenian'),
    button('Remove English'),
    clearButton(page, 'Country'),
    textInput(page, 'Country'),
    textInput(page, 'Short bio'),
    textInput(page, 'Donation'),
    textInput(page, 'Age'),
    textInput(page, 'Email'),
    textInput(page, 'Full name'),
  ];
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
  expect(expected).toMatchObject({ ticket: 'standard', topics: [], notes: NOTES });

  // nothing is touched yet: no field shows an error, although several are invalid; Register stays enabled, a submit
  // of the invalid form would show every error and send nothing
  await expect(form(page).locator('.v-input--error')).toHaveCount(0);
  await expect(form(page).getByRole('button', { name: 'Register' })).toBeEnabled();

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

  // the donation replaces its default, is stepped with ArrowUp and the step control, and a typed fraction is appended
  // to the stepped whole number; once the user leaves, it shows the two decimals of its precision
  const donation = textInput(page, 'Donation');
  await expect(donation).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('25.5');
  await page.keyboard.press('ArrowUp');
  await expect(donation).toHaveValue('26');
  await field(page, 'Donation').getByTestId('increment').click();
  await expect(donation).toBeFocused();
  await expect(donation).toHaveValue('26.5');
  await field(page, 'Donation').getByTestId('increment').click();
  await expect(donation).toHaveValue('27');
  await page.keyboard.press('End');
  await page.keyboard.type('.5');
  await expect(donation).toHaveValue('27.5');
  await page.keyboard.press('Tab');
  await expect(donation).toHaveValue('27.50');
  expected.fee = 27.5;

  // two lines of bio
  await expect(textInput(page, 'Short bio')).toBeFocused();
  await page.keyboard.type('Backend developer.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Likes Vue.');
  await page.keyboard.press('Tab');
  expected.bio = 'Backend developer.\nLikes Vue.';
  await expectValue(page, expected);

  // country: typed to filter, picked with a click, left with Tab past its clear button
  await expect(textInput(page, 'Country')).toBeFocused();
  await page.keyboard.type('Slo');
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Slovenia' }).click();
  await tabThrough(page, [clearButton(page, 'Country'), textInput(page, 'Languages')]);
  await expect(chips(page, 'Country')).toHaveText(['Slovenia']);
  await expectNoError(page, 'Country');
  expected.country = 'si';
  await expectValue(page, expected);

  // languages: one picked with the keyboard, one with the mouse, the menu closed with Escape
  await page.keyboard.type('Eng');
  await expect(menu(page).getByRole('option', { name: 'English' })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'German' }).click();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(chips(page, 'Languages')).toHaveText(['English', 'German']);
  expected.languages = ['en', 'de'];
  await expectValue(page, expected);

  // track: choices fetched from the server as the user types
  await tabThrough(page, [clearButton(page, 'Languages'), textInput(page, 'Track')]);
  await page.keyboard.type('Dat');
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Data' }).click();
  await expect(chips(page, 'Track')).toHaveText(['Data']);
  expected.track = 'data';
  await expectValue(page, expected);

  // ticket, which takes no empty value: another choice picked, then Backspace and Delete keep it
  await tabThrough(page, [clearButton(page, 'Track'), textInput(page, 'Ticket')]);
  await expect(chips(page, 'Ticket')).toHaveText(['Standard']);
  await field(page, 'Ticket').locator('.v-field').click();
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Student' }).click();
  await expect(chips(page, 'Ticket')).toHaveText(['Student']);
  await expect(textInput(page, 'Ticket')).toBeFocused();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Delete');
  await expect(chips(page, 'Ticket')).toHaveText(['Student']);
  expected.ticket = 'student';
  await expectValue(page, expected);

  // topics, which take no empty value and new tags: Backspace and Delete remove chips down to the last one, which
  // stays; a typed topic is added as a tag with Enter
  await tabThrough(page, [textInput(page, 'Topics')]);
  await page.keyboard.type('Vu');
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Vue' }).click();
  await page.keyboard.type('Test');
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Testing' }).click();
  await expect(chips(page, 'Topics')).toHaveText(['Vue', 'Testing']);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(chips(page, 'Topics')).toHaveText(['Vue']);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Delete');
  await expect(chips(page, 'Topics')).toHaveText(['Vue']);
  await expect(field(page, 'Topics').getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  await page.keyboard.type('Accessibility');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(chips(page, 'Topics')).toHaveText(['Vue', 'Accessibility']);
  expected.topics = ['vue', 'Accessibility'];
  await expectValue(page, expected);

  // date, time and date with time, typed
  await tabThrough(page, [dateTimeInput(page, 'Arrival Date')]);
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
  await tabThrough(page, [clearButton(page, 'Dinner')]);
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
  await tabThrough(page, [mon]);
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
  await tabThrough(page, [form(page).getByRole('checkbox', { name: 'Wed' }), newsletter]);
  await page.keyboard.press('Space');
  await expect(newsletter).toBeChecked();
  expected.newsletter = true;
  await expectValue(page, expected);

  // badge colour typed over the default, then a colour picked in the picker and confirmed with OK
  const badgeColour = textInput(page, 'Badge colour');
  await page.keyboard.press('Tab');
  await expect(badgeColour).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('#FF5722');
  await page.keyboard.press('Tab');
  await expect(menu(page)).toHaveCount(0);
  await expect(badgeColour).toHaveValue('#FF5722');
  await expectValue(page, { ...expected, badgeColor: '#FF5722' });
  await badgeColour.click();
  const picker = page.getByRole('dialog', { name: 'Badge colour' });
  await expect(picker).toBeVisible();
  await picker.locator('.v-color-picker-canvas').click({ position: { x: 240, y: 30 } });
  await picker.getByRole('button', { name: 'Ok' }).click();
  await expect(picker).toBeHidden();
  await expect(badgeColour).not.toHaveValue('#FF5722');
  const picked = await badgeColour.inputValue();
  expect(picked).toMatch(/^#[0-9A-F]{6}([0-9A-F]{2})?$/);
  expected.badgeColor = picked;
  await expectValue(page, expected);

  // a CV picked, removed and picked again; a photo picked and removed
  const cvChooser = await openFileChooser(page, '.form-journey .df-input-wrapper:has(.v-file-input)');
  await cvChooser.setFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 cv') });
  await expect(field(page, 'CV')).toContainText('cv.pdf');
  await expectValue(page, { ...expected, cv: 'files/cv.pdf' });
  await clearButton(page, 'CV').click();
  await expect(field(page, 'CV')).not.toContainText('cv.pdf');
  await expectValue(page, { ...expected, cv: null });
  const cvAgain = await openFileChooser(page, '.form-journey .df-input-wrapper:has(.v-file-input)');
  await cvAgain.setFiles({ name: 'cv-2026.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 cv') });
  await expect(field(page, 'CV')).toContainText('cv-2026.pdf');
  expected.cv = 'files/cv-2026.pdf';
  await expectValue(page, expected);
  const photoChooser = await openFileChooser(page, '.form-journey .df-image-placeholder');
  await photoChooser.setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await expect(form(page).locator('.df-image-preview img')).toBeVisible();
  await expectValue(page, { ...expected, photo: 'images/photo.png' });
  await clearButton(page, 'Photo').click();
  await expect(form(page).locator('.df-image-preview img')).toHaveCount(0);
  await expect(form(page).locator('.df-image-placeholder')).toBeVisible();
  expected.photo = null;
  await expectValue(page, expected);

  // notes, which end with a list: a click into the list and out again leaves the value as it was
  const notes = form(page).locator('.ProseMirror');
  await notes.locator('li').last().click();
  await expect(notes).toBeFocused();
  await clickOutside(page);
  await expectValue(page, expected);

  // a word made bold from the toolbar, and a sentence typed in the paragraph after the list
  await notes.getByText('Vegetarian meals, please.').dblclick({ position: { x: 5, y: 5 } });
  await form(page).getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(notes.locator('strong')).toHaveText('Vegetarian');
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('Thank you.');
  await clickOutside(page);
  expected.notes = '<p><strong>Vegetarian</strong> meals, please.</p><ul><li><p>No nuts</p></li></ul><p>Thank you.</p>';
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
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Croatia' }).click();
  await clickOutside(page);
  await expect(chips(page, 'Country')).toHaveText(['Croatia']);
  expected.country = 'hr';
  await field(page, 'Languages').locator('.v-field').click();
  const german = menu(page).getByRole('option', { name: 'German' });
  await expect(german).toHaveAttribute('aria-selected', 'true');
  await german.click();
  await expect(german).toHaveAttribute('aria-selected', 'false');
  await expect(chips(page, 'Languages')).toHaveText(['English']);
  await menuEntered(page);
  await menu(page).getByRole('option', { name: 'Slovenian' }).click();
  await clickOutside(page);
  await expect(chips(page, 'Languages')).toHaveText(['English', 'Slovenian']);
  expected.languages = ['en', 'sl'];
  await expectValue(page, expected);

  // walking back through the whole form with Shift+Tab and leaving it changes nothing; the walk starts in a paragraph,
  // as Shift+Tab in a list item lifts the item out of the list
  await notes.locator('p').first().click();
  await expect(notes).toBeFocused();
  await tabThrough(page, backwardStops(page), 'Shift+Tab');
  await clickOutside(page);
  await expectValue(page, expected);
  await expect(chips(page, 'Country')).toHaveText(['Croatia']);
  await expect(chips(page, 'Languages')).toHaveText(['English', 'Slovenian']);
  await expect(chips(page, 'Track')).toHaveText(['Data']);
  await expect(chips(page, 'Ticket')).toHaveText(['Student']);
  await expect(chips(page, 'Topics')).toHaveText(['Vue', 'Accessibility']);
  await expect(dateTimeInput(page, 'Arrival Date')).toHaveValue(shownDates[0]);
  await expect(dateTimeInput(page, 'Talk time Time')).toHaveValue(shownDates[1]);
  await expect(dateTimeInput(page, 'Dinner Date')).toHaveValue(shownDates[2]);
  await expect(dateTimeInput(page, 'Dinner Time')).toHaveValue(shownDates[3]);
  await expect(textInput(page, 'Donation')).toHaveValue('27.50');
  await expect(badgeColour).toHaveValue(picked);
  await expect(form(page).locator('.v-input--error')).toHaveCount(0);

  // submit: the submitted value holds every field as the user left it
  const register = form(page).getByRole('button', { name: 'Register' });
  await expect(register).toBeEnabled();
  // Register during an upload waits and submits the new CV: a CV is picked again and Register is clicked in the same
  // task, so the click lands while the upload (100 ms in the demo) runs. The pick leaves Register enabled; the click
  // disables it while the submit waits for the upload and runs, and the submitted value holds the new CV.
  const cvInput = form(page).locator('.df-input-wrapper:has(.v-file-input) input[type="file"]');
  const atClick = await cvInput.evaluate(async (input, button) => {
    const states: boolean[] = [];
    (window as unknown as { registerDisabled: boolean[] }).registerDisabled = states;
    new MutationObserver(() => states.push((button as HTMLButtonElement).disabled)).observe(button, {
      attributes: true,
      attributeFilter: ['disabled'],
    });
    const picked = new DataTransfer();
    picked.items.add(new File(['%PDF-1.4 cv'], 'cv-final.pdf', { type: 'application/pdf' }));
    (input as HTMLInputElement).files = picked.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    // one macrotask: Vue renders the pick, the upload is still running
    await new Promise((resolve) => setTimeout(resolve, 0));
    const state = {
      uploading: input.closest('.df-input-wrapper')!.querySelector('[role="progressbar"]') !== null,
      disabled: (button as HTMLButtonElement).disabled,
    };
    (button as HTMLButtonElement).click();
    return state;
  }, await register.elementHandle());
  expect(atClick).toEqual({ uploading: true, disabled: false });
  expected.cv = 'files/cv-final.pdf';
  // the output reads 'nothing submitted' until the submit has waited for the upload
  await expect(form(page).locator('.journey-submitted')).not.toHaveText('nothing submitted');
  expect(JSON.parse((await form(page).locator('.journey-submitted').textContent()) ?? 'null')).toEqual(expected);
  await expect(register).toBeEnabled();
  expect(await page.evaluate(() => (window as unknown as { registerDisabled: boolean[] }).registerDisabled)).toEqual([
    true,
    false,
  ]);
  expect(Object.keys(expected).sort()).toEqual(Object.keys(await currentValue(page)).sort());
  expect(pageErrors).toEqual([]);
});
