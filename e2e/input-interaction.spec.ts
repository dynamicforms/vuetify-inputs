import { chooseOption } from './helpers';
import { expect, type Locator, type Page, test } from './test';

// Scenario tests of form work in df-input and df-text-area: each step is a mouse or keyboard action of a user, and
// what the user sees is checked after leaving the field (Tab, Shift+Tab, a click outside) and after coming back to it.

// the wrapper of the df-input or df-text-area whose label is `label`
function field(page: Page, label: string | RegExp): Locator {
  return page
    .locator('.df-input-container, .df-textarea-container')
    .filter({ has: page.locator('.v-field__field .v-field-label', { hasText: label }) });
}

function input(page: Page, label: string | RegExp): Locator {
  return field(page, label).locator('input, textarea:not(.v-textarea__sizer)');
}

function messages(page: Page, label: string | RegExp): Locator {
  return field(page, label).locator('.v-messages');
}

// a click on the page outside every field and button
async function clickOutside(page: Page) {
  await page.mouse.click(5, 5);
}

// the value a demo of the number example shows for the field named `name`
function shownValue(page: Page, name: string): Locator {
  return page.locator('.value-item', { hasText: `${name}:` });
}

async function expectError(page: Page, label: string | RegExp, text: string | RegExp) {
  await expect(field(page, label).locator('.v-input')).toHaveClass(/v-input--error/);
  await expect(messages(page, label)).toContainText(text);
}

async function expectNoError(page: Page, label: string | RegExp) {
  await expect(field(page, label).locator('.v-input')).not.toHaveClass(/v-input--error/);
}

test.describe('df-input of type text', () => {
  const label = 'Input Field';
  const fieldValue = (page: Page) => page.locator('.demo-container').first().locator('pre');

  test.beforeEach(async ({ page }) => {
    await page.goto('/examples/df-input');
  });

  test('text typed, left with Tab and extended after Shift+Tab is kept after a click outside', async ({ page }) => {
    await input(page, label).click();
    await page.keyboard.type('Ann');
    await page.keyboard.press('Tab');

    await expect(input(page, label)).not.toBeFocused();
    await expect(input(page, label)).toHaveValue('Ann');
    await expect(fieldValue(page)).toHaveText('Ann');

    await page.keyboard.press('Shift+Tab');
    await expect(input(page, label)).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.type('a Smith');
    await clickOutside(page);

    await expect(input(page, label)).toHaveValue('Anna Smith');
    await expect(fieldValue(page)).toHaveText('Anna Smith');
    await expectNoError(page, label);
  });

  test('errors show once the field is left and follow later edits', async ({ page }) => {
    await input(page, label).click();
    await page.keyboard.type('ab');
    await expectNoError(page, label);

    await page.keyboard.press('Tab');
    await expectError(page, label, 'Length must be between 3 and 50');

    await input(page, label).click();
    await page.keyboard.press('End');
    await page.keyboard.type('c');
    await clickOutside(page);
    await expectNoError(page, label);
    await expect(fieldValue(page)).toHaveText('abc');

    await input(page, label).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Tab');
    await expect(input(page, label)).toHaveValue('');
    await expectError(page, label, 'Please enter a value');
  });

  test('Backspace and Escape edit the text and leave it in the field', async ({ page }) => {
    await input(page, label).click();
    await page.keyboard.type('Hello');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Escape');
    await clickOutside(page);

    await expect(input(page, label)).toHaveValue('Hell');
    await expect(fieldValue(page)).toHaveText('Hell');
  });

  test('a disabled field takes no typing, and an enabled one again does', async ({ page }) => {
    await input(page, label).click();
    await page.keyboard.type('kept');
    await page.getByRole('button', { name: 'Disable Field' }).click();

    await expect(input(page, label)).toBeDisabled();
    await input(page, label).click({ force: true });
    await page.keyboard.type('xyz');
    await expect(input(page, label)).toHaveValue('kept');

    await page.getByRole('button', { name: 'Enable Field' }).click();
    await input(page, label).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' text');
    await page.keyboard.press('Tab');
    await expect(input(page, label)).toHaveValue('kept text');
    await expect(fieldValue(page)).toHaveText('kept text');

    await page.getByRole('button', { name: 'Reset Field' }).click();
    await expect(input(page, label)).toHaveValue('');
  });

  test('a password field hides its text and keeps it after Tab', async ({ page }) => {
    await chooseOption(page, page.locator('.v-autocomplete', { hasText: 'Select Input Type' }), 'Password');

    await input(page, label).click();
    await page.keyboard.type('s3cret');
    await page.keyboard.press('Tab');

    await expect(input(page, label)).toHaveAttribute('type', 'password');
    await expect(input(page, label)).toHaveValue('s3cret');
    await expect(fieldValue(page)).toHaveText('s3cret');
  });
});

test.describe('df-input of type number', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/examples/df-input');
  });

  test('a number typed into Quantity is kept when the user tabs on, comes back and clicks away', async ({ page }) => {
    const quantity = input(page, 'Quantity');
    await quantity.click();
    await page.keyboard.press('End');
    await page.keyboard.type('5');
    await expect(quantity).toHaveValue('15');

    await page.keyboard.press('Tab');
    await expect(input(page, 'Price')).toBeFocused();
    await expect(quantity).toHaveValue('15');
    await expect(shownValue(page, 'Quantity')).toContainText('15');
    await expect(page.getByText('Total:', { exact: false }).locator('..')).toContainText('$164.85');

    await page.keyboard.press('Shift+Tab');
    await expect(quantity).toBeFocused();
    await page.keyboard.type('7');
    await clickOutside(page);

    await expect(quantity).toHaveValue('7');
    await expect(shownValue(page, 'Quantity')).toContainText('7');
    await expectNoError(page, 'Quantity');
  });

  test('step buttons and arrow keys change the value, and the value stays after leaving', async ({ page }) => {
    const quantity = field(page, 'Quantity');
    await expect(quantity.getByTestId('decrement')).toBeDisabled();

    await quantity.getByTestId('increment').click();
    await quantity.getByTestId('increment').click();
    await quantity.getByTestId('decrement').click();
    await expect(input(page, 'Quantity')).toHaveValue('2');

    await input(page, 'Quantity').click();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');

    await expect(input(page, 'Quantity')).toHaveValue('3');
    await expect(shownValue(page, 'Quantity')).toContainText('3');

    await page.getByRole('button', { name: 'Increase Quantity' }).click();
    await expect(input(page, 'Quantity')).toHaveValue('4');
  });

  test('a value above max shows an error while typing and is set to max on blur', async ({ page }) => {
    const quantity = input(page, 'Quantity');
    await quantity.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('150');

    await expect(field(page, 'Quantity').locator('.v-input')).toHaveClass(/v-input--error/);
    await clickOutside(page);

    await expect(quantity).toHaveValue('100');
    await expect(shownValue(page, 'Quantity')).toContainText('100');
    await expectNoError(page, 'Quantity');
    await expect(field(page, 'Quantity').getByTestId('increment')).toBeDisabled();
  });

  test('a cleared Quantity is an error, unless null values are allowed', async ({ page }) => {
    const quantity = input(page, 'Quantity');
    await quantity.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Tab');

    await expect(quantity).toHaveValue('');
    await expectError(page, 'Quantity', 'Please enter a value');
    await expect(page.getByText('Total:', { exact: false }).locator('..')).toContainText('N/A');

    await page
      .locator('.v-checkbox, .df-checkbox-container', { hasText: 'Allow null values' })
      .locator('input')
      .click();
    await expectNoError(page, 'Quantity');
    await expect(quantity).toHaveValue('');
  });

  test('Price keeps its precision through typing, Tab, re-focus and editing', async ({ page }) => {
    const price = input(page, 'Price');
    await price.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('5.555');
    await expect(price).toHaveValue('5.55');

    await page.keyboard.press('Tab');
    await expect(price).toHaveValue('5.55');
    await expect(shownValue(page, 'Price')).toContainText('5.55');

    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('0');
    await page.keyboard.press('Enter');
    await clickOutside(page);

    await expect(price).toHaveValue('50.00');
    await expect(shownValue(page, 'Price')).toContainText('50');
    await expect(page.getByText('Total:', { exact: false }).locator('..')).toContainText('$50.00');
  });

  test('a whole Price shows its decimals when unfocused, without them while focused', async ({ page }) => {
    const price = input(page, 'Price');
    await price.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('12');
    await page.keyboard.press('Tab');
    await expect(price).toHaveValue('12.00');

    await page.keyboard.press('Shift+Tab');
    await expect(price).toHaveValue('12');
    await page.keyboard.type('8');
    await clickOutside(page);

    await expect(price).toHaveValue('8.00');
    await expect(shownValue(page, 'Price')).toContainText('8');
  });

  test('a digit typed after stepping Price to a whole number is appended', async ({ page }) => {
    const price = input(page, 'Price');
    await price.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('10.99');
    await page.keyboard.press('ArrowUp');
    await expect(price).toHaveValue('11');

    await page.keyboard.press('End');
    await page.keyboard.type('5');
    await page.keyboard.press('Tab');

    await expect(price).toHaveValue('115.00');
  });

  test('a digit typed after stepping Price with the increment button is appended', async ({ page }) => {
    const price = input(page, 'Price');
    await price.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('10.99');
    await field(page, 'Price').getByTestId('increment').click();
    await expect(price).toBeFocused();
    await expect(price).toHaveValue('11');

    await page.keyboard.press('End');
    await page.keyboard.type('5');
    await clickOutside(page);

    await expect(price).toHaveValue('115.00');
    await expect(shownValue(page, 'Price')).toContainText('115');
  });

  test('Amount takes both separators through typing, Tab and re-focus', async ({ page }) => {
    const amount = input(page, 'Amount');
    await amount.click();
    await page.keyboard.type('12,345');
    await expect(amount).toHaveValue('12.34');

    await page.keyboard.press('Tab');
    await expect(amount).toHaveValue('12.34');
    await expect(shownValue(page, 'Amount')).toContainText('12.34');

    await page.keyboard.press('Shift+Tab');
    await page.keyboard.type('7.5');
    await clickOutside(page);

    await expect(amount).toHaveValue('7.50');
    await expect(shownValue(page, 'Amount')).toContainText('7.5');

    await amount.click();
    await page.keyboard.press('End');
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('Backspace');
    await page.keyboard.press('Tab');
    await expect(amount).toHaveValue('');
    await expect(shownValue(page, 'Amount')).toHaveText(/Amount:\s*$/);
  });
});

test.describe('df-text-area', () => {
  const label = 'Description';
  const fieldValue = (page: Page) => page.locator('.demo-container').first().locator('pre');

  test.beforeEach(async ({ page }) => {
    await page.goto('/examples/df-text-area');
  });

  test('lines typed after Tab and Shift+Tab are kept, and the area grows up to max rows', async ({ page }) => {
    const area = input(page, label);
    const initialHeight = await area.evaluate((el) => el.clientHeight);

    await area.click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type(' More.');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Line 2');
    await page.keyboard.press('Tab');

    await expect(area).not.toBeFocused();
    await expect(fieldValue(page)).toContainText('More.\nLine 2');

    await page.keyboard.press('Shift+Tab');
    await expect(area).toBeFocused();
    for (let i = 3; i <= 14; i += 1) {
      await page.keyboard.press('Enter');
      await page.keyboard.type(`Line ${i}`);
    }
    await clickOutside(page);

    const value = await area.inputValue();
    expect(value.split('\n')).toHaveLength(14);
    expect(value).toMatch(/More\.\nLine 2\nLine 3\n.*Line 14$/s);
    await expect(fieldValue(page)).toContainText('Line 14');
    const grown = await area.evaluate((el) => ({ height: el.clientHeight, scroll: el.scrollHeight }));
    expect(grown.height).toBeGreaterThan(initialHeight);
    expect(grown.scroll).toBeGreaterThan(grown.height);
  });

  test('a cleared area stays empty after Escape and a click outside, and takes text again', async ({ page }) => {
    const area = input(page, label);
    await area.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Escape');
    await clickOutside(page);

    await expect(area).toHaveValue('');
    await expect(fieldValue(page)).toHaveText('');

    await page.getByRole('button', { name: 'Disable Field' }).click();
    await expect(area).toBeDisabled();
    await page.getByRole('button', { name: 'Enable Field' }).click();
    await area.click();
    await page.keyboard.type('abc');
    await page.keyboard.press('Tab');
    await expect(area).toHaveValue('abc');
    await expect(fieldValue(page)).toHaveText('abc');
  });
});

test.describe('a form of inputs', () => {
  test('a form filled field by field with Tab, with mistakes fixed later, becomes valid', async ({ page }) => {
    await page.goto('/examples/validators');
    const submit = page.getByRole('button', { name: 'Submit' });
    const output = page.locator('.demo-output');

    await input(page, 'Username').click();
    await page.keyboard.press('Tab');
    await expectError(page, 'Username', 'Please enter a value');

    await page.keyboard.type('john@');
    await page.keyboard.press('Tab');
    await expectError(page, 'Email', 'Please enter a valid email address');

    await page.keyboard.type('5');
    await page.keyboard.press('Tab');
    await expectError(page, 'Age', 'Value must be between 18 and 100');
    await expect(input(page, 'Age')).toHaveValue('5');

    await input(page, 'Email').click();
    await page.keyboard.press('End');
    await page.keyboard.type('example.com');
    await page.keyboard.press('Tab');
    await expectNoError(page, 'Email');

    await input(page, 'Age').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('42');
    await clickOutside(page);
    await expectNoError(page, 'Age');

    await input(page, 'Username').click();
    await page.keyboard.type('john');
    await clickOutside(page);
    await expectNoError(page, 'Username');

    await input(page, 'Bio').click();
    await page.keyboard.type('short');
    await clickOutside(page);
    await expectError(page, 'Bio', 'Length must be between 10 and 200');
    await input(page, 'Bio').click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type(' biography');
    await page.keyboard.press('Tab');
    await expectNoError(page, 'Bio');

    await expect(input(page, 'Username')).toHaveValue('john');
    await expect(input(page, 'Email')).toHaveValue('john@example.com');
    await expect(input(page, 'Age')).toHaveValue('42');
    await expect(input(page, 'Bio')).toHaveValue('short biography');
    await expect(output).toContainText('"username": "john"');
    await expect(output).toContainText('"email": "john@example.com"');
    await expect(output).toContainText('"age": 42');
    await expect(output).toContainText('"bio": "short biography"');
    // the role, a df-select, is still empty
    await expect(submit).toBeDisabled();

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(input(page, 'Username')).toHaveValue('');
    await expect(input(page, 'Age')).toHaveValue('');
    await expect(input(page, 'Bio')).toHaveValue('');
  });

  test('the hint gives way to errors once the field is left, and a group error follows both fields', async ({
    page,
  }) => {
    await page.goto('/examples/df-input-hint');
    const email = input(page, 'Email');
    await email.click();
    await page.keyboard.type('abc');
    await expect(messages(page, 'Email')).toContainText('We use it for the receipt only');

    await page.keyboard.press('Tab');
    await expectError(page, 'Email', 'Please enter a valid email address');

    await email.click();
    await page.keyboard.press('End');
    await page.keyboard.type('@example.com');
    await clickOutside(page);
    await expectNoError(page, 'Email');
    await expect(messages(page, 'Email')).toHaveText('We use it for the receipt only');
    await expect(email).toHaveValue('abc@example.com');

    const groupHint = page.getByText('The two entries do not match', { exact: true });
    await input(page, /^Password$/).click();
    await page.keyboard.type('secret');
    await input(page, 'Repeat password').click();
    await page.keyboard.type('secreT');
    await page.keyboard.press('Tab');
    await expect(groupHint).toBeVisible();

    await input(page, 'Repeat password').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('t');
    await clickOutside(page);
    await expect(groupHint).toHaveCount(0);
    await expect(input(page, /^Password$/)).toHaveValue('secret');
    await expect(input(page, 'Repeat password')).toHaveValue('secret');
  });
});
