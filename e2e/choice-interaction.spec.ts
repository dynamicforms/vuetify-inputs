import { expect, type Locator, type Page, test } from './test';

import { chooseOption } from './helpers';

// Scenario tests of the choice components as a user works a form: every value is checked again after the focus
// leaves the field (Tab, a click elsewhere) and after it returns, not only right after the first action.

// errors thrown in the page while a test runs
function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

// clicks the page heading: the focus leaves the field and any open menu closes
async function clickOutside(page: Page) {
  await page.locator('h1').first().click();
}

test.describe('df-checkbox', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto('/examples/df-checkbox');
    await page.getByRole('button', { name: 'Stop Auto Toggle' }).click();
  });

  // the card of a demo checkbox, holding its buttons and the "Value:" line
  const card = (page: Page, title: string) => page.locator('.v-card--variant-outlined', { hasText: title });
  const shownValue = (container: Locator) => container.locator('div', { hasText: /^Value:/ });

  test('a binary checkbox keeps its value after the focus leaves and returns', async ({ page }) => {
    const errors = collectPageErrors(page);
    const binary = card(page, 'Binary Checkbox');
    const checkbox = page.getByRole('checkbox', { name: 'Binary checkbox' });

    await checkbox.click();
    await expect(checkbox).toBeChecked();
    await clickOutside(page);
    await expect(checkbox).toBeChecked();
    await expect(shownValue(binary)).toHaveText('Value: true');

    await binary.locator('label', { hasText: 'Binary checkbox' }).click();
    await expect(checkbox).not.toBeChecked();
    await expect(checkbox).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Toggle Value' })).toBeFocused();
    await expect(checkbox).not.toBeChecked();
    await expect(shownValue(binary)).toHaveText('Value: false');

    await page.keyboard.press('Shift+Tab');
    await expect(checkbox).toBeFocused();
    await page.keyboard.press('Space');
    await expect(checkbox).toBeChecked();
    await page.keyboard.press('Enter');
    await expect(checkbox).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(checkbox).toBeChecked();
    await expect(shownValue(binary)).toHaveText('Value: true');

    await page.getByRole('button', { name: 'Toggle Value' }).click();
    await expect(checkbox).not.toBeChecked();
    await expect(shownValue(binary)).toHaveText('Value: false');
    expect(errors).toEqual([]);
  });

  test('a ternary checkbox cycles null, false, true by mouse and keyboard and keeps each state on blur', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const ternary = card(page, 'Ternary Checkbox');
    const checkbox = page.getByRole('checkbox', { name: /^Ternary checkbox/ });
    const states = [
      { value: 'false', checked: false },
      { value: 'true', checked: true },
      { value: 'null', checked: 'mixed' },
    ] as const;
    const expectState = async (state: (typeof states)[number]) => {
      await expect(shownValue(ternary)).toHaveText(`Value: ${state.value}`);
      if (state.checked === 'mixed') await expect(checkbox).toBeChecked({ indeterminate: true });
      else if (state.checked) await expect(checkbox).toBeChecked();
      else await expect(checkbox).not.toBeChecked();
    };

    await expectState(states[2]);
    for (const state of states) {
      await checkbox.click();
      await expectState(state);
      await clickOutside(page);
      await expectState(state);
    }

    await checkbox.focus();
    for (const state of states) {
      await page.keyboard.press('Space');
      await expectState(state);
    }
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Set to Null' })).toBeFocused();
    await expectState(states[2]);

    await checkbox.click();
    await expectState(states[0]);
    await page.getByRole('button', { name: 'Set to Null' }).click();
    await expectState(states[2]);
    expect(errors).toEqual([]);
  });

  test('a disabled checkbox does not change until it is enabled again', async ({ page }) => {
    const ternary = card(page, 'Ternary Checkbox');
    const checkbox = page.getByRole('checkbox', { name: /^Ternary checkbox/ });

    await ternary.getByRole('button', { name: 'Disable Field' }).click();
    await expect(checkbox).toBeDisabled();
    await checkbox.click({ force: true });
    await expect(shownValue(ternary)).toHaveText('Value: null');

    await ternary.getByRole('button', { name: 'Enable Field' }).click();
    await expect(checkbox).toBeEnabled();
    await checkbox.click();
    await expect(shownValue(ternary)).toHaveText('Value: false');
  });
});

test.describe('df-input-group', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto('/examples/df-input-group');
  });

  const day = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });
  const group = (page: Page) => page.locator('.demo-row .df-input-group');

  test('days ticked by keyboard and mouse stay ticked while the user moves through the form', async ({ page }) => {
    const errors = collectPageErrors(page);
    const course = page.getByLabel('Course');
    const hours = page.getByLabel('Hours');

    await course.click();
    await course.fill('Diving');
    await page.keyboard.press('Tab');
    await expect(day(page, 'Mon')).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(day(page, 'Wed')).toBeFocused();
    await page.keyboard.press('Space');
    await clickOutside(page);

    await expect(course).toHaveValue('Diving');
    await expect(day(page, 'Mon')).toBeChecked();
    await expect(day(page, 'Tue')).not.toBeChecked();
    await expect(day(page, 'Wed')).toBeChecked();

    await day(page, 'Sun').click();
    await page.keyboard.press('Tab');
    await expect(hours).toBeFocused();
    await hours.fill('18:30');
    await page.keyboard.press('Shift+Tab');
    await expect(day(page, 'Sun')).toBeFocused();
    await expect(day(page, 'Sun')).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(hours).toHaveValue('18:30');
    for (const name of ['Mon', 'Wed', 'Sun']) await expect(day(page, name)).toBeChecked();
    await expect(group(page)).not.toContainText('Choose at least one day');
    expect(errors).toEqual([]);
  });

  test('the group error shows when the last day is unticked and clears when a day is ticked', async ({ page }) => {
    await day(page, 'Fri').click();
    await day(page, 'Fri').click();
    await clickOutside(page);
    await expect(group(page)).toContainText('Choose at least one day');
    await expect(day(page, 'Fri')).not.toBeChecked();

    await page.locator('.demo-row label', { hasText: /^Thu$/ }).click();
    await expect(day(page, 'Thu')).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(day(page, 'Fri')).toBeFocused();
    await expect(group(page)).not.toContainText('Choose at least one day');
    await expect(day(page, 'Thu')).toBeChecked();
  });

  test('ticked days survive a change of direction and variant made with the selects above', async ({ page }) => {
    // fails while df-select loses its selection on blur: the direction becomes null and the group loses its layout
    test.fail();
    await day(page, 'Tue').click();
    await chooseOption(page, page.locator('.input-group-demo .v-field').nth(2), 'column');
    await clickOutside(page);
    await expect(page.locator('.demo-row .df-input-group-content')).toHaveClass(/df-input-group--column/);
    await chooseOption(page, page.locator('.input-group-demo .v-field').nth(0), 'solo');
    await clickOutside(page);

    await expect(day(page, 'Tue')).toBeChecked();
    await day(page, 'Tue').click();
    await expect(day(page, 'Tue')).not.toBeChecked();
    await expect(group(page)).toContainText('Choose at least one day');
  });
});

test.describe('df-color', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto('/examples/df-color');
  });

  const field = (page: Page, name: string | RegExp) => page.getByRole('combobox', { name, exact: true });
  const picker = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });
  const basicDemo = (page: Page) => page.locator('.demo-container').first();
  const fieldValue = (page: Page) => basicDemo(page).locator('div', { hasText: /^Field value:/ });
  const directValue = (page: Page) => basicDemo(page).locator('div', { hasText: /^Direct v-model value:/ });

  test('a colour picked and confirmed with OK stays after the field loses focus', async ({ page }) => {
    const errors = collectPageErrors(page);
    const color = field(page, 'Choose a color');

    await color.click();
    const dialog = picker(page, 'Choose a color');
    await expect(dialog).toBeVisible();
    await expect(color).toHaveAttribute('aria-expanded', 'true');
    await dialog.locator('.v-color-picker-canvas').click({ position: { x: 240, y: 30 } });
    await expect(color).toHaveValue('#42A5F5');
    await dialog.getByRole('button', { name: 'Ok' }).click();
    await expect(dialog).toBeHidden();
    const picked = await color.inputValue();
    expect(picked).toMatch(/^#[0-9A-F]{6}$/);
    expect(picked).not.toBe('#42A5F5');
    await expect(fieldValue(page)).toHaveText(`Field value: ${picked}`);

    await clickOutside(page);
    await expect(color).toHaveValue(picked);
    await expect(fieldValue(page)).toHaveText(`Field value: ${picked}`);
    await color.focus();
    await page.keyboard.press('Tab');
    await expect(color).toHaveValue(picked);
    expect(errors).toEqual([]);
  });

  test('a colour picked and then dismissed by Escape, Cancel or a click outside is not written', async ({ page }) => {
    const color = field(page, 'Choose a color');
    const dialog = picker(page, 'Choose a color');
    const pickSomething = async () => {
      await color.click();
      await dialog.locator('.v-color-picker-canvas').click({ position: { x: 40, y: 120 } });
    };

    await pickSomething();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(color).toHaveValue('#42A5F5');

    await pickSomething();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(color).toHaveValue('#42A5F5');

    await pickSomething();
    await clickOutside(page);
    await expect(dialog).toBeHidden();
    await expect(color).toHaveValue('#42A5F5');
    await expect(fieldValue(page)).toHaveText('Field value: #42A5F5');
  });

  test('a hex value typed in the field stays, and an invalid one shows its error until it is corrected', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const color = field(page, 'Choose a color');
    const demo = basicDemo(page);
    const error = 'Please enter a valid hex color code';

    await color.click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('#00ff00');
    await page.keyboard.press('Tab');
    await expect(field(page, /Direct/)).toBeFocused();
    await expect(color).toHaveValue('#00ff00');
    await expect(fieldValue(page)).toHaveText('Field value: #00ff00');

    await page.keyboard.press('Shift+Tab');
    await expect(color).toBeFocused();
    await page.keyboard.press('End');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
    await clickOutside(page);
    await expect(color).toHaveValue('#00f');
    await expect(demo.locator('.v-messages').first()).toContainText(error);

    await color.focus();
    await page.keyboard.press('End');
    await page.keyboard.type('ABC');
    await page.keyboard.press('Enter');
    await clickOutside(page);
    await expect(color).toHaveValue('#00fABC');
    await expect(demo.locator('.v-messages').first()).not.toContainText(error);
    await expect(fieldValue(page)).toHaveText('Field value: #00fABC');
    expect(errors).toEqual([]);
  });

  test('a nullable colour is cleared by its clear button and by deleting the text, and stays cleared', async ({
    page,
  }) => {
    const direct = field(page, /Direct/);

    await page.getByRole('button', { name: /^Clear Direct/ }).click();
    await expect(direct).toBeFocused();
    await expect(direct).toHaveValue('');
    await clickOutside(page);
    await expect(directValue(page)).toHaveText('Direct v-model value: No color selected');

    await direct.click();
    await page.keyboard.press('Escape');
    await page.keyboard.type('#abcdef');
    await page.keyboard.press('Tab');
    await expect(direct).toHaveValue('#abcdef');
    await expect(directValue(page)).toHaveText('Direct v-model value: #abcdef');

    await direct.click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await clickOutside(page);
    await expect(direct).toHaveValue('');
    await expect(directValue(page)).toHaveText('Direct v-model value: No color selected');
  });

  test('a disabled colour field opens no picker and keeps its value', async ({ page }) => {
    const color = field(page, 'Choose a color');
    await page.getByRole('button', { name: 'Red' }).click();
    await expect(color).toHaveValue('#FF0000');
    await page.getByRole('button', { name: 'Disable Field' }).click();
    // a field without a picker is a plain text box
    const disabled = page.getByRole('textbox', { name: 'Choose a color', exact: true });
    await expect(disabled).toBeDisabled();
    await expect(disabled).toHaveValue('#FF0000');
    await disabled.click({ force: true });
    await expect(picker(page, 'Choose a color')).toBeHidden();

    await page.getByRole('button', { name: 'Enable Field' }).click();
    await page.getByRole('button', { name: 'Reset Field' }).click();
    await expect(color).toHaveValue('#42A5F5');
    await expect(fieldValue(page)).toHaveText('Field value: #42A5F5');
  });

  test('a hexagon cell picked with the mouse previews, is written by OK and stays after blur', async ({ page }) => {
    const errors = collectPageErrors(page);
    const color = field(page, '6 levels');
    const dialog = picker(page, '6 levels');
    const preview = page.locator('.demo-color-preview').first();

    await color.click();
    const cell = dialog.locator('.df-hexagon-cell').nth(10);
    const cellColor = (await cell.getAttribute('aria-label'))!;
    await cell.click();
    await expect(cell).toHaveAttribute('aria-checked', 'true');
    await expect(preview).toHaveText(cellColor);
    await expect(color).toHaveValue('#3f8fd2');

    await dialog.getByRole('button', { name: 'Ok' }).click();
    await expect(dialog).toBeHidden();
    await expect(color).toHaveValue(cellColor);
    await clickOutside(page);
    await expect(color).toHaveValue(cellColor);
    await expect(preview).toHaveText(cellColor);

    await color.click();
    const other = dialog.locator('.df-hexagon-cell').nth(3);
    await other.click();
    await clickOutside(page);
    await expect(dialog).toBeHidden();
    await expect(color).toHaveValue(cellColor);

    await color.click();
    const doubled = dialog.locator('.df-hexagon-cell').nth(20);
    const doubledColor = (await doubled.getAttribute('aria-label'))!;
    await doubled.dblclick();
    await expect(dialog).toBeHidden();
    await expect(color).toHaveValue(doubledColor);
    await clickOutside(page);
    await expect(color).toHaveValue(doubledColor);
    expect(errors).toEqual([]);
  });

  test('a hexagon colour is chosen with the keyboard alone', async ({ page }) => {
    const color = field(page, '6 levels');
    const dialog = picker(page, '6 levels');

    await color.focus();
    await page.keyboard.press('ArrowDown');
    await expect(dialog).toBeVisible();
    await expect(color).toBeFocused();
    await page.keyboard.press('Tab');
    const focusedCell = dialog.locator('.df-hexagon-cell:focus');
    await expect(focusedCell).toHaveCount(1);
    await page.keyboard.press('ArrowRight');
    const chosen = (await focusedCell.getAttribute('aria-label'))!;
    await page.keyboard.press('Enter');
    await expect(dialog.locator('.df-hexagon-cell:focus')).toHaveAttribute('aria-checked', 'true');
    await dialog.getByRole('button', { name: 'Ok' }).focus();
    await page.keyboard.press('Enter');

    await expect(dialog).toBeHidden();
    await expect(color).toHaveValue(chosen);
    await page.keyboard.press('Tab');
    await expect(color).toHaveValue(chosen);
  });

  test('a typed colour is normalised when the user leaves the field or presses Enter', async ({ page }) => {
    const color = field(page, 'Web-safe color');
    const value = page.locator('.demo-container', { has: color }).locator('div', { hasText: /^Value:/ });

    await color.click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('#123456');
    await expect(color).toHaveValue('#123456');
    await page.keyboard.press('Tab');
    await expect(color).toHaveValue('#003366');
    await expect(value).toHaveText('Value: #003366');

    await color.click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('#9a9a9a');
    await page.keyboard.press('Enter');
    await expect(color).toHaveValue('#999999');
    await clickOutside(page);
    await expect(color).toHaveValue('#999999');
    await expect(value).toHaveText('Value: #999999');
  });
});

test.describe('df-actions', () => {
  const alerts = (page: Page) => {
    const messages: string[] = [];
    page.on('dialog', async (dialog) => {
      messages.push(dialog.message());
      await dialog.accept();
    });
    return messages;
  };
  const action = (page: Page, name: string) =>
    page.locator('.actions-container').getByRole('button', { name, exact: true });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto('/examples/df-actions');
  });

  for (const simple of [false, true]) {
    const mode = simple ? 'simple mode' : 'v-btn';
    test(`actions run on click, Enter and Space, ${mode}`, async ({ page }) => {
      const messages = alerts(page);
      const errors = collectPageErrors(page);
      if (simple) await page.getByRole('checkbox', { name: 'Simple' }).click();

      await action(page, 'Delete').click();
      await expect.poll(() => messages).toEqual(['Action "delete" clicked']);
      await action(page, 'Delete').focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => messages.length).toBe(2);
      await action(page, 'Cancel').focus();
      await page.keyboard.press('Space');
      await expect.poll(() => messages).toEqual([
        'Action "delete" clicked',
        'Action "delete" clicked',
        'Action "cancel" clicked',
      ]);
      expect(errors).toEqual([]);
    });

    test(`a running action is disabled until it settles and a disabled section runs nothing, ${mode}`, async ({
      page,
    }) => {
      const messages = alerts(page);
      if (simple) await page.getByRole('checkbox', { name: 'Simple' }).click();
      const save = action(page, 'Save');

      await save.focus();
      await page.keyboard.press('Enter');
      await expect(save).toBeDisabled();
      await expect(save).toHaveAttribute('aria-busy', 'true');
      await save.click({ force: true });
      await expect(save).toBeEnabled({ timeout: 5000 });
      expect(messages).toEqual(['Action "save" done']);

      await page.getByRole('checkbox', { name: 'Section enabled' }).click();
      for (const name of ['Save', 'Delete', 'Cancel']) await expect(action(page, name)).toBeDisabled();
      await action(page, 'Delete').click({ force: true });
      await page.getByRole('checkbox', { name: 'Section enabled' }).click();
      await expect(action(page, 'Delete')).toBeEnabled();
      await action(page, 'Delete').click();
      await expect.poll(() => messages).toEqual(['Action "save" done', 'Action "delete" clicked']);
    });
  }

  // Vuetify 4 thresholds: sm from 600 px, md from 840 px, lg from 1145 px
  for (const { width, label, icon } of [
    { width: 700, label: false, icon: true },
    { width: 900, label: true, icon: false },
    { width: 1200, label: true, icon: true },
  ]) {
    test(`the buttons follow their render options at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ['Save', 'Delete', 'Cancel']) {
        const button = action(page, name);
        await expect(button).toBeVisible();
        if (label) await expect(button).toHaveText(name);
        else await expect(button).toHaveText('');
        await expect(button.locator('.cached-icon-wrapper, .v-icon')).toHaveCount(icon ? 1 : 0);
      }
    });
  }

  test('a button size chosen in the select stays after the select loses focus', async ({ page }) => {
    // fails while df-select loses its selection on blur: the demo's size becomes null and throws
    test.fail();
    const errors = collectPageErrors(page);
    await chooseOption(page, page.locator('.v-field', { hasText: 'Button size' }), 'group small');
    await expect(action(page, 'Save')).toHaveClass(/v-btn--size-small/);
    await clickOutside(page);

    await expect(page.locator('.v-field', { hasText: 'Button size' })).toContainText('group small');
    for (const name of ['Save', 'Delete', 'Cancel']) await expect(action(page, name)).toHaveClass(/v-btn--size-small/);
    await action(page, 'Cancel').click();
    expect(errors).toEqual([]);
  });
});
