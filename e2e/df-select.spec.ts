import { expect, type Page, test, menuEntered } from './test';

const basicSelect = (page: Page) => page.locator('.demo-container').first().locator('.v-input').first();

async function pickFruits(page: Page) {
  // until it renders in the browser, the select is a read-only text field
  await expect(basicSelect(page)).toHaveClass(/v-autocomplete/);
  await basicSelect(page).locator('.v-field').click();
  for (const fruit of ['Apple', 'Banana', 'Durian', 'Elderflower']) {
    await menuEntered(page);
    await page.locator('.v-overlay-container .v-list-item', { hasText: fruit }).first().click();
  }
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
}

test('wrapped chips stack the clear button above the arrow; a wider field puts them on one row', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 900 });
  await page.goto('/examples/df-select');
  await pickFruits(page);
  await expect(basicSelect(page)).toHaveClass(/df-select-multirow/);

  await page.setViewportSize({ width: 1100, height: 900 });
  await expect(basicSelect(page)).not.toHaveClass(/df-select-multirow/);

  await page.setViewportSize({ width: 480, height: 900 });
  await expect(basicSelect(page)).toHaveClass(/df-select-multirow/);
});

test('the layout settles at every width', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await page.goto('/examples/df-select');
  await pickFruits(page);

  for (let width = 760; width >= 440; width -= 4) {
    await page.setViewportSize({ width, height: 900 });
    const classes = await basicSelect(page).evaluate(async (el) => {
      const seen: boolean[] = [];
      for (let frame = 0; frame < 6; frame++) {
        await new Promise(requestAnimationFrame);
        seen.push(el.classList.contains('df-select-multirow'));
      }
      return seen;
    });
    expect(new Set(classes.slice(2)).size, `width ${width}: ${classes}`).toBe(1);
  }
});

test('Enter and Space on a chip close button remove that chip only and move focus to the next one', async ({ page }) => {
  await page.goto('/examples/df-select');
  await pickFruits(page);
  const chips = basicSelect(page).locator('.v-chip');
  await expect(chips).toHaveText(['Apple', 'Banana', 'Cherry', 'Durian', 'Elderflower']);

  await basicSelect(page).getByRole('button', { name: 'Remove Apple' }).focus();
  await page.keyboard.press('Enter');
  await expect(chips).toHaveText(['Banana', 'Cherry', 'Durian', 'Elderflower']);
  await expect(page.getByRole('button', { name: 'Remove Banana' })).toBeFocused();
  await expect(basicSelect(page).locator('input:not([type="hidden"])')).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press(' ');
  await expect(chips).toHaveText(['Cherry', 'Durian', 'Elderflower']);
  await expect(page.getByRole('button', { name: 'Remove Cherry' })).toBeFocused();

  // a held Space sends repeated keydowns and removes one chip
  await page.keyboard.down(' ');
  await page.keyboard.down(' ');
  await page.keyboard.down(' ');
  await page.keyboard.up(' ');
  await expect(chips).toHaveText(['Durian', 'Elderflower']);
  await expect(page.getByRole('button', { name: 'Remove Durian' })).toBeFocused();
});

for (const [name, key] of [
  ['Enter', 'Enter'],
  ['Space', ' '],
]) {
  test(`Tab reaches the clear button; ${name} clears the value and focuses the input`, async ({ page }) => {
    await page.goto('/examples/df-select');
    await expect(basicSelect(page)).toHaveClass(/v-autocomplete/);
    const chips = basicSelect(page).locator('.v-chip');
    const input = basicSelect(page).locator('input:not([type="hidden"])');
    const clear = basicSelect(page).getByRole('button', { name: 'Clear Choose your fruit' });
    await expect(chips).toHaveText(['Cherry']);

    await input.focus();
    await page.keyboard.press('Tab');
    await expect(clear).toBeFocused();

    await page.keyboard.press(key);
    await expect(chips).toHaveCount(0);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await expect(clear).toBeHidden();
  });
}

test('the input is described by the chosen choices', async ({ page }) => {
  await page.goto('/examples/df-select');
  await expect(basicSelect(page)).toHaveClass(/v-autocomplete/);
  const input = basicSelect(page).locator('input:not([type="hidden"])');
  await expect(input).toHaveAccessibleDescription('Cherry');

  await pickFruits(page);
  await expect(input).toHaveAccessibleDescription('Apple Banana Cherry Durian Elderflower');
});
