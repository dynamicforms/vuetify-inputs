import { expect, test } from './test';

import { dragFile, dropFile, openFileChooser, pasteFile } from './helpers';

const sample = { name: 'sample.txt', type: 'text/plain', text: 'hello' };

test.beforeEach(async ({ page }) => {
  await page.goto('/examples/df-file');
  await page.waitForSelector('.df-input-wrapper');
});

test('clicking the field opens the native file chooser', async ({ page }) => {
  const chooser = await openFileChooser(page, '.df-input-wrapper');

  expect(chooser.isMultiple()).toBe(false);
});

test('dragging a file highlights the field with one outline, and dropping it uploads it and clears the highlight', async ({
  page,
}) => {
  const input = page.locator('.df-input-wrapper input[type="file"]');
  const fileInput = page.locator('.v-file-input');
  await dragFile(page, input, 'dragover', sample);

  await expect(fileInput).toHaveClass(/v-file-input--dragging/);
  await expect(fileInput).toHaveCSS('outline-style', 'dashed');
  await expect(fileInput.locator('.v-field')).toHaveCSS('outline-style', 'none');

  await dropFile(page, input, sample);

  await expect(fileInput).not.toHaveClass(/v-file-input--dragging/);
  await expect(page.locator('.df-input-wrapper .v-field__input')).toContainText('sample.txt', { timeout: 10000 });
});

test('a drag that leaves the field clears the highlight', async ({ page }) => {
  const input = page.locator('.df-input-wrapper input[type="file"]');
  const fileInput = page.locator('.v-file-input');
  await dragFile(page, input, 'dragover', sample);
  await expect(fileInput).toHaveClass(/v-file-input--dragging/);

  await fileInput
    .locator('.v-field')
    .evaluate((field) =>
      field.dispatchEvent(new DragEvent('dragleave', { bubbles: true, relatedTarget: document.body })),
    );

  await expect(fileInput).not.toHaveClass(/v-file-input--dragging/);
});

test('pasting a file into the focused field uploads it', async ({ page }) => {
  await pasteFile(page, page.locator('.df-input-wrapper input[type="file"]'), sample);

  await expect(page.locator('.df-input-wrapper .v-field__input')).toContainText('sample.txt', { timeout: 10000 });
});

test('a disabled field shows no highlight and takes no dropped file', async ({ page }) => {
  await page.getByRole('button', { name: /disable field/i }).click();
  const input = page.locator('.df-input-wrapper input[type="file"]');
  const fileInput = page.locator('.v-file-input');

  await dragFile(page, input, 'dragover', sample);
  await expect(fileInput).not.toHaveClass(/v-file-input--dragging/);
  await dropFile(page, input, sample);
  // a drop the field took would have set the input's files and started the upload by now
  await page.waitForTimeout(500);

  expect(await input.evaluate((el: HTMLInputElement) => el.files?.length ?? 0)).toBe(0);
  await expect(page.locator('.demo-container pre')).toHaveText('contracts/existing-agreement.pdf');
});

test('the download button shows no native button border or background', async ({ page }) => {
  const button = page.locator('.df-file-download-btn');

  await expect(button).toHaveCSS('border-top-style', 'none');
  await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(button).toHaveCSS('padding-top', '0px');
});
