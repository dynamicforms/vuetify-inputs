import { expect, type Locator, type Page, test } from './test';

// Scenario tests of df-rtf-editor driven like a user: mouse, keyboard, toolbar menus. Every scenario checks the editor
// and the value bound to the field (the demo's "HTML Output") after the user leaves the field, not only right after
// the action.

const RED_SQUARE_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGM4YWSEBzGMSmNDADQHdTFYnw0tAAAAAElFTkSuQmCC';
const RED_SQUARE_URL = `data:image/png;base64,${RED_SQUARE_BASE64}`;

const content = (page: Page) => page.locator('.rtf-editor .rtf-content');
const field = (page: Page) => page.locator('.rtf-editor .v-field');
const bound = (page: Page) => page.locator('.demo-container pre');
const toolbarButton = (page: Page, title: string) =>
  page.locator(`.rtf-toolbar [title="${title}"], .rtf-toolbar [aria-label="${title}"]`).first();
const toolbarMenu = (page: Page, label: string) =>
  page.locator('.rtf-toolbar .v-btn', {
    hasText: new RegExp(`^\\s*${label}\\s*$`, 'i'),
  });
const openMenu = (page: Page) => page.locator('.v-overlay--active .v-overlay__content');
const menuItem = (page: Page, text: string) =>
  openMenu(page).locator('.v-list-item', {
    hasText: new RegExp(`^\\s*${text}\\s*$`),
  });

// opens a toolbar menu with a click on its button and waits until it has finished opening
async function openToolbarMenu(page: Page, button: Locator) {
  await settle(page);
  await button.click();
  await expect(openMenu(page)).toHaveCount(1);
  await settle(page);
}
const menuInput = (page: Page) => openMenu(page).locator('.v-text-field input');
const menuButton = (page: Page, text: string) =>
  openMenu(page).locator('.v-btn', {
    hasText: new RegExp(`^\\s*${text}\\s*$`, 'i'),
  });

// waits until the menus' open and close transitions are over: a menu restores the focus when its transition ends
async function settle(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length))
    .toBe(0);
}

// a click on the page next to the demo, outside every field and overlay
async function clickOutside(page: Page) {
  await settle(page);
  await page.mouse.click(5, 300);
}

// places the caret at the end of `block` with a mouse click and End
async function clickToEnd(page: Page, block: Locator) {
  await block.click();
  await page.keyboard.press('End');
}

// selects `text` inside the editor, the way a double click selects a word
async function selectText(page: Page, text: string) {
  await content(page).evaluate((root, text) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const start = (node as Text).data.indexOf(text);
      if (start >= 0) {
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, start + text.length);
        getSelection()?.removeAllRanges();
        getSelection()?.addRange(range);
        return;
      }
    }
    throw new Error(`"${text}" is not in the editor`);
  }, text);
}

// the user has left the field: it is no longer focused and the bound value is final
async function leaveField(page: Page) {
  await clickOutside(page);
  await expect(field(page)).not.toHaveClass(/v-field--focused/);
}

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/(www\.)?(youtube|youtube-nocookie|player\.vimeo)\.com\//, (route) => route.abort());
  await page.goto('/examples/df-rtf-editor');
  await expect(content(page)).toHaveAttribute('contenteditable', 'true');
});

test('typed text stays in the editor and the value after clicking outside, Tab and editing it again', async ({
  page,
}) => {
  const paragraph = content(page).locator('p').nth(1);
  await clickToEnd(page, paragraph);
  await expect(field(page)).toHaveClass(/v-field--focused/);
  await page.keyboard.type(' Typed text.');
  await leaveField(page);
  await expect(paragraph).toHaveText('You can: Typed text.');
  await expect(bound(page)).toContainText('<p>You can: Typed text.</p>');

  await clickToEnd(page, paragraph);
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  await expect(page.locator('.rtf-editor .df-clear-button')).toBeFocused();
  await expect(bound(page)).toContainText('<p>You can: Typed </p>');

  await page.keyboard.press('Shift+Tab');
  await expect(content(page)).toBeFocused();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Last paragraph');
  await page.keyboard.press('Escape');
  await leaveField(page);
  await expect(content(page).locator('p').last()).toHaveText('Last paragraph');
  await expect(bound(page)).toContainText('<p>Last paragraph</p>');
});

test('a heading chosen from the toolbar menu with the mouse or the keyboard survives leaving the field', async ({
  page,
}) => {
  await clickToEnd(page, content(page).locator('p', { hasText: 'This is a' }));
  await openToolbarMenu(page, toolbarMenu(page, 'Paragraph'));
  await menuItem(page, 'Heading 3').click();
  await expect(openMenu(page)).toHaveCount(0);
  await expect(content(page)).toBeFocused();
  await page.keyboard.type(' X');
  await leaveField(page);
  await expect(content(page).locator('h3')).toHaveText(/This is a rich text editor .* X$/);
  await expect(bound(page)).toContainText('<h3>This is a <strong>rich text editor</strong>');

  // the menu shows the block of the caret; Escape and a click outside close it without a change
  await content(page).locator('h3').click();
  await openToolbarMenu(page, toolbarMenu(page, 'Heading 3'));
  await page.keyboard.press('Escape');
  await expect(openMenu(page)).toHaveCount(0);
  await openToolbarMenu(page, toolbarMenu(page, 'Heading 3'));
  await clickOutside(page);
  await expect(openMenu(page)).toHaveCount(0);
  await expect(bound(page)).toContainText('<h3>This is a');

  await content(page).locator('h3').click();
  await openToolbarMenu(page, toolbarMenu(page, 'Heading 3'));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(openMenu(page)).toHaveCount(0);
  await expect(content(page)).toBeFocused();
  await leaveField(page);
  await expect(bound(page)).toContainText('<h1>This is a');
  await expect(toolbarMenu(page, 'Heading 1')).toHaveCount(1);
});

test('a named style from the Style menu survives leaving the field', async ({ page }) => {
  await content(page).locator('p', { hasText: 'You can' }).click();
  await openToolbarMenu(page, toolbarMenu(page, 'Style'));
  await menuItem(page, 'Info box').click();
  await leaveField(page);
  await expect(content(page).locator('p.info-box')).toHaveText('You can:');
  await expect(bound(page)).toContainText('<p class="info-box">You can:</p>');
});

test('lists change type and nesting from the toolbar and the keyboard', async ({ page }) => {
  await content(page).locator('li', { hasText: 'much more' }).click();
  await toolbarButton(page, 'Bulleted list').click();
  await expect(toolbarButton(page, 'Bulleted list')).not.toHaveClass(/v-btn--active/);
  await toolbarButton(page, 'Numbered list').click();
  await expect(toolbarButton(page, 'Numbered list')).toHaveClass(/v-btn--active/);
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Sub item');
  await page.keyboard.press('Tab');
  await expect(content(page).locator('ol ol li')).toHaveText('Sub item');
  await expect(content(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(content(page).locator('ol ol')).toHaveCount(0);
  await toolbarButton(page, 'Increase indent').click();
  await leaveField(page);
  await expect(content(page).locator('ol ol li')).toHaveText('Sub item');
  await expect(bound(page)).toContainText('<ol><li><p>And much more...</p><ol><li><p>Sub item</p></li></ol></li></ol>');
});

test('bold from the keyboard and italic from the selection popup survive leaving the field', async ({ page }) => {
  await content(page).click();
  await selectText(page, 'Welcome');
  await page.keyboard.press('Control+b');
  await expect(page.locator('.rtf-bubble-menu')).toBeVisible();
  await page.locator('.rtf-bubble-menu .v-btn').nth(1).click();
  await leaveField(page);
  await expect(content(page).locator('h2 strong em')).toHaveText('Welcome');
  await expect(bound(page)).toContainText('<h2><strong><em>Welcome</em></strong> to RTF Editor</h2>');
});

test('a link entered in the link menu is kept, shown again when the menu reopens and can be made downloadable', async ({
  page,
}) => {
  await content(page).click();
  await selectText(page, 'headings');
  await openToolbarMenu(page, toolbarButton(page, 'Link'));
  await expect(menuInput(page)).toBeFocused();
  await page.keyboard.type('https://example.com');
  await page.keyboard.press('Enter');
  await expect(content(page).locator('a', { hasText: 'headings' })).toHaveAttribute('href', 'https://example.com');
  await page.keyboard.press('Escape');
  await expect(openMenu(page)).toHaveCount(0);
  await leaveField(page);
  await expect(bound(page)).toContainText('href="https://example.com">headings</a>');

  await content(page).locator('a', { hasText: 'headings' }).click();
  await expect(toolbarButton(page, 'Link')).toHaveClass(/v-btn--active/);
  await openToolbarMenu(page, toolbarButton(page, 'Link'));
  await expect(menuInput(page)).toHaveValue('https://example.com');
  await openMenu(page).locator('.v-checkbox input').check();
  await menuButton(page, 'Apply').click();
  await clickOutside(page);
  await expect(openMenu(page)).toHaveCount(0);
  await expect(field(page)).not.toHaveClass(/v-field--focused/);
  await expect(bound(page)).toContainText('download="file"');
  await expect(content(page).locator('a', { hasText: 'headings' })).toHaveAttribute('download', 'file');
});

test('a link set from the selection popup is kept after leaving the field', async ({ page }) => {
  await content(page).click();
  await selectText(page, 'tables');
  page.once('dialog', (dialog) => dialog.accept('https://popup.example'));
  await page.locator('.rtf-bubble-menu .v-btn').nth(2).click();
  await leaveField(page);
  await expect(bound(page)).toContainText('href="https://popup.example">tables</a>');
});

test('images inserted by URL and by upload are kept after leaving the field', async ({ page }) => {
  await clickToEnd(page, content(page).locator('h2'));
  await openToolbarMenu(page, toolbarButton(page, 'Image'));
  await expect(menuInput(page)).toBeFocused();
  await menuInput(page).fill(RED_SQUARE_URL);
  await menuButton(page, 'Insert').click();
  await clickOutside(page);
  await expect(openMenu(page)).toHaveCount(0);
  await expect(content(page).locator('h2 [data-resize-container]')).toHaveCount(1);
  await expect(bound(page)).toContainText(`to RTF Editor<img src="${RED_SQUARE_URL}"`);

  await clickToEnd(page, content(page).locator('p').first());
  await openToolbarMenu(page, toolbarButton(page, 'Image'));
  await page.locator('.rtf-toolbar input[type=file]').setInputFiles({
    name: 'red.png',
    mimeType: 'image/png',
    buffer: Buffer.from(RED_SQUARE_BASE64, 'base64'),
  });
  await expect(content(page).locator('p').first().locator('[data-resize-container]')).toHaveCount(1);
  await leaveField(page);
  await expect(bound(page)).toContainText(/This is a .*<img src="data:image\/png;base64,/);
});

test('a video URL inserts a player and any other URL a link, both kept after leaving the field', async ({ page }) => {
  await clickToEnd(page, content(page).locator('h2'));
  await openToolbarMenu(page, toolbarButton(page, 'Insert media'));
  await expect(menuInput(page)).toBeFocused();
  await page.keyboard.type('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await leaveField(page);
  await expect(content(page).locator('iframe')).toHaveAttribute('src', 'https://www.youtube.com/embed/dQw4w9WgXcQ');
  await expect(bound(page)).toContainText('src="https://www.youtube.com/embed/dQw4w9WgXcQ"');

  await clickToEnd(page, content(page).locator('p').nth(1));
  await openToolbarMenu(page, toolbarButton(page, 'Insert media'));
  await menuInput(page).fill('https://example.com/page');
  await menuButton(page, 'Insert').click();
  await leaveField(page);
  await expect(content(page).locator('a[href="https://example.com/page"]')).toHaveText('https://example.com/page');
  await expect(bound(page)).toContainText('href="https://example.com/page"');
});

test('a table is filled with Tab and Shift+Tab, grows from the table menu and is kept after leaving the field', async ({
  page,
}) => {
  await content(page).locator('p').first().click();
  await page.keyboard.press('Control+End');
  await openToolbarMenu(page, toolbarButton(page, 'Table'));
  await expect(menuItem(page, 'Add row below')).toHaveClass(/v-list-item--disabled/);
  await menuItem(page, 'Insert table').click();
  await expect(content(page)).toBeFocused();
  await page.keyboard.type('A');
  await page.keyboard.press('Tab');
  await page.keyboard.type('B');
  // Shift+Tab selects the text of the previous cell; End keeps it and moves the caret after it
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('End');
  await page.keyboard.type('a');
  await leaveField(page);
  await expect(content(page).locator('table th').nth(0)).toHaveText('Aa');
  await expect(content(page).locator('table th').nth(1)).toHaveText('B');

  await content(page).locator('table td').first().click();
  await openToolbarMenu(page, toolbarButton(page, 'Table'));
  await menuItem(page, 'Add row below').click();
  await expect(content(page).locator('table tr')).toHaveCount(4);
  await leaveField(page);
  await expect(bound(page)).toContainText('<th><p>Aa</p></th><th><p>B</p></th>');
  await expect.poll(async () => ((await bound(page).innerText()).match(/<tr>/g) ?? []).length).toBe(4);
});

test('undo and redo from the toolbar and the keyboard change the editor and the value', async ({ page }) => {
  const paragraph = content(page).locator('p').nth(1);
  await clickToEnd(page, paragraph);
  await page.keyboard.type(' abc');
  await leaveField(page);
  await expect(bound(page)).toContainText('<p>You can: abc</p>');

  await toolbarButton(page, 'Undo').click();
  await expect(paragraph).toHaveText('You can:');
  await expect(toolbarButton(page, 'Undo')).toBeDisabled();
  await toolbarButton(page, 'Redo').click();
  await expect(paragraph).toHaveText('You can: abc');
  await expect(content(page)).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(paragraph).toHaveText('You can:');
  await page.keyboard.press('Control+Shift+z');
  await expect(paragraph).toHaveText('You can: abc');
  await page.keyboard.press('Control+z');
  await leaveField(page);
  await expect(bound(page)).toContainText('<p>You can:</p>');
});

test('alignment chosen in the toolbar is kept after leaving the field', async ({ page }) => {
  await content(page).locator('h2').click();
  await toolbarButton(page, 'Align centre').click();
  await expect(toolbarButton(page, 'Align centre')).toHaveClass(/v-btn--active/);
  await leaveField(page);
  await expect(bound(page)).toContainText('<h2 style="text-align: center;">Welcome to RTF Editor</h2>');
  await content(page).locator('h2').click();
  await expect(toolbarButton(page, 'Align centre')).toHaveClass(/v-btn--active/);
});

test('emptying the editor gives an empty value, and new text after it is kept', async ({ page }) => {
  await content(page).locator('p').first().click();
  await toolbarButton(page, 'Select all').click();
  await expect(content(page)).toBeFocused();
  await page.keyboard.press('Delete');
  await leaveField(page);
  await expect(bound(page)).toHaveText('');

  await content(page).click();
  await page.keyboard.type('Fresh');
  await page.keyboard.press('Tab');
  await expect(bound(page)).toHaveText('<p>Fresh</p>');

  await content(page).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await leaveField(page);
  await expect(bound(page)).toHaveText('');
});

test('the clear button empties the editor and leaves it ready for typing', async ({ page }) => {
  await content(page).locator('p').first().click();
  await page.locator('.rtf-editor .df-clear-button').click();
  await expect(content(page)).toHaveText('');
  await expect(bound(page)).toHaveText('');
  await content(page).click();
  await page.keyboard.type('x');
  await leaveField(page);
  await expect(bound(page)).toHaveText('<p>x</p>');
});

test('a value set from outside replaces the content, and editing goes on from it', async ({ page }) => {
  await page.locator('.demo-container .v-btn', { hasText: /reset content/i }).click();
  await expect(content(page)).toHaveText('Content has been reset.');
  await clickToEnd(page, content(page).locator('p'));
  await page.keyboard.type(' More.');
  await leaveField(page);
  await expect(bound(page)).toHaveText('<p>Content has been reset. More.</p>');
});

test('an editor enabled again after being disabled takes typing', async ({ page }) => {
  await page.locator('.demo-container .v-btn', { hasText: /disable editor/i }).click();
  await expect(content(page)).toHaveAttribute('contenteditable', 'false');
  await page.locator('.demo-container .v-btn', { hasText: /enable editor/i }).click();
  await expect(content(page)).toHaveAttribute('contenteditable', 'true');
  await clickToEnd(page, content(page).locator('p').nth(1));
  await page.keyboard.type(' ok');
  await leaveField(page);
  await expect(bound(page)).toContainText('<p>You can: ok</p>');
});

// the demo's document ends with a list: a click lets TipTap's trailing-node plugin append an empty paragraph, which is
// no edit of the user and must not reach the value
test('a click into a disabled editor and typing leave its value as it was', async ({ page }) => {
  await page.locator('.demo-container .v-btn', { hasText: /disable editor/i }).click();
  await expect(content(page)).toHaveAttribute('contenteditable', 'false');
  const before = await bound(page).innerText();
  await content(page).locator('li').last().click({ force: true });
  await page.keyboard.type('nope');
  await leaveField(page);
  await expect(bound(page)).toHaveText(before, { timeout: 2000 });
});

test('focusing and leaving the editor without typing adds no empty paragraph to the value', async ({ page }) => {
  await expect(content(page).locator(':scope > *').last()).toHaveJSProperty('tagName', 'UL');
  await expect(bound(page)).toHaveText(/<\/ul>$/);
  const before = await bound(page).innerText();
  await content(page).locator('li').last().click();
  await expect(content(page)).toBeFocused();
  await leaveField(page);
  await expect(bound(page)).toHaveText(before, { timeout: 2000 });
});

// a click dispatched by script reaches a disabled button too
test('the toolbar of a disabled editor is disabled and edits nothing', async ({ page }) => {
  const before = await bound(page).innerText();
  await page.locator('.demo-container .v-btn', { hasText: /disable editor/i }).click();
  await expect(content(page)).toHaveAttribute('contenteditable', 'false');
  await expect(page.locator('.rtf-toolbar')).toHaveClass(/rtf-toolbar--disabled/, { timeout: 2000 });
  const buttons = page.locator('.rtf-toolbar button');
  expect(await buttons.count()).toBeGreaterThan(20);
  for (const button of await buttons.all()) await expect(button).toBeDisabled();
  await toolbarButton(page, 'Horizontal line').dispatchEvent('click');
  await toolbarButton(page, 'Select all').dispatchEvent('click');
  await expect(content(page)).toHaveAttribute('contenteditable', 'false');
  await expect(content(page).locator('hr')).toHaveCount(0);
  expect(await page.evaluate(() => getSelection()?.toString())).not.toContain('And much more...');
  await expect(bound(page)).toHaveText(before);
});

test('the toolbar of a read-only editor edits nothing, and Select all selects the content', async ({ page }) => {
  const before = await bound(page).innerText();
  await page.locator('.demo-container .v-btn', { hasText: /make read-only/i }).click();
  await expect(content(page)).toHaveAttribute('contenteditable', 'false');
  const buttons = page.locator('.rtf-toolbar button');
  for (const button of await buttons.all()) {
    if ((await button.getAttribute('title')) === 'Select all') await expect(button).toBeEnabled();
    else await expect(button).toBeDisabled();
  }
  await toolbarButton(page, 'Horizontal line').dispatchEvent('click');
  await toolbarButton(page, 'Select all').click();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString() ?? '')).toContain('And much more...');
  await expect.poll(() => page.evaluate(() => getSelection()?.toString() ?? '')).toContain('Welcome to RTF Editor');
  await expect(content(page).locator('hr')).toHaveCount(0);
  await leaveField(page);
  await expect(bound(page)).toHaveText(before);

  await page.locator('.demo-container .v-btn', { hasText: /make editable/i }).click();
  await expect(content(page)).toHaveAttribute('contenteditable', 'true');
  await expect(toolbarButton(page, 'Horizontal line')).toBeEnabled();
});

// the selection popup of a disabled or read-only editor is not shown: its buttons would edit the value
for (const mode of ['disable editor', 'make read-only']) {
  test(`a text selection in an editor after "${mode}" shows no selection popup`, async ({ page }) => {
    const before = await bound(page).innerText();
    await content(page).locator('p').first().click();
    await selectText(page, 'rich text editor');
    await expect(page.locator('.rtf-bubble-menu')).toBeVisible();

    await page.locator('.demo-container .v-btn', { hasText: new RegExp(mode, 'i') }).click();
    await expect(content(page)).toHaveAttribute('contenteditable', 'false');
    await expect(page.locator('.rtf-bubble-menu')).toBeHidden();
    await selectText(page, 'This is a');
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe('This is a');
    // the popup shows 250 ms after the selection changes
    await page.waitForTimeout(750);
    await expect(page.locator('.rtf-bubble-menu')).toBeHidden();
    await expect(bound(page)).toHaveText(before);
  });
}

// the floating label lies under the field's content, which receives the click
test('a click on the field label moves the focus into the editor', async ({ page }) => {
  const box = await page.locator('.rtf-editor .v-field-label--floating').boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(content(page)).toBeFocused({ timeout: 2000 });
});
