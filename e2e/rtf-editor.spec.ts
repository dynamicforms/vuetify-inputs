import { expect, Page, test } from './test';

import { pasteData } from './helpers';

// a decodable 10x10 PNG: TipTap's resize NodeView stays hidden until the image fires load or error
const RED_SQUARE =
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGM4YWSEBzGMSmNDADQHdTFYnw0tAAAAAElFTkSuQmCC';

const TABLE_WITH_TWO_IMAGES = `<table style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col
  style="min-width: 25px;"></colgroup><tbody><tr>
  <td><p><img src="data:image/png;base64,${RED_SQUARE}" alt="small" width="118" height="79"></p></td>
  <td><p><img src="data:image/png;base64,${RED_SQUARE}" alt="large" width="368" height="389"></p></td>
</tr></tbody></table>`;

// Word's clipboard HTML for a shaded table cell: mso-* styles plus a plain `background`/`bgcolor`, which Word exports
// as black for the "Automatic" theme colour
const WORD_TABLE_WITH_BLACK_SHADING = `<html xmlns:o="urn:schemas-microsoft-com:office:office">
<body lang=EN-US style='tab-interval:36.0pt'>
<table class=MsoTableGrid border=1 style='border-collapse:collapse;mso-border-alt:solid windowtext .5pt'>
<tr><td style='border:solid windowtext 1.0pt;background:black;mso-background-themecolor:text1' bgcolor=black>
<p class=MsoNormal><span lang=EN-US>Hello <b>World</b><o:p></o:p></span></p>
</td></tr></table>
</body></html>`;

async function pasteHtml(page: Page, html: string) {
  await page.click('.rtf-content');
  await pasteData(page.locator('.rtf-content'), 'text/html', html);
  await page.waitForTimeout(300);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/examples/df-rtf-editor');
  await page.waitForSelector('.rtf-content');
});

test('pasting a Word table drops the background and bgcolor of its cells', async ({ page }) => {
  await pasteHtml(page, WORD_TABLE_WITH_BLACK_SHADING);

  const td = page.locator('.rtf-content td').first();
  await expect(td).toHaveText(/Hello\s*World/);
  await expect(td).not.toHaveAttribute('style', /background/);
  await expect(td).not.toHaveAttribute('bgcolor', /.+/);
  await expect(td).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('an image shows visible resize handles on hover, sized and coloured', async ({ page }) => {
  await pasteHtml(page, TABLE_WITH_TWO_IMAGES);

  const image = page.locator('.rtf-content img[src^="data:"]').last();
  await image.scrollIntoViewIfNeeded();
  await image.hover();

  const container = page.locator('.rtf-content [data-resize-container]').last();
  const handle = container.locator('[data-resize-handle="bottom-right"]');
  await expect(handle).toHaveCSS('opacity', '1');
  const box = await handle.boundingBox();
  expect(box?.width).toBeGreaterThan(0);
  expect(box?.height).toBeGreaterThan(0);
});

test('the selection bubble menu stays hidden for an image but still works for text', async ({ page }) => {
  await pasteHtml(page, TABLE_WITH_TWO_IMAGES);

  const image = page.locator('.rtf-content img[src^="data:"]').last();
  await image.scrollIntoViewIfNeeded();
  await image.click({ force: true });
  await expect(page.locator('.rtf-bubble-menu')).toHaveCount(0);

  const paragraph = page.locator('.rtf-content p').first();
  await paragraph.click();
  await page.keyboard.press('Home');
  await page.keyboard.down('Shift');
  await page.keyboard.press('End');
  await page.keyboard.up('Shift');
  await expect(page.locator('.rtf-bubble-menu')).toBeVisible();
});

// pastes a PNG file into the editor and, when `thenClick` names a button, clicks it in the same task, before the
// browser has read the file
async function pasteImageFile(page: Page, thenClick?: string) {
  await page.click('.rtf-content');
  await page.locator('.rtf-content').evaluate(
    (el, { base64, thenClick }) => {
      const clipboardData = new DataTransfer();
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      clipboardData.items.add(new File([bytes], 'square.png', { type: 'image/png' }));
      // Firefox ignores the clipboardData option of the ClipboardEvent constructor
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      el.dispatchEvent(event);
      if (thenClick) {
        const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === thenClick);
        button!.click();
      }
    },
    { base64: RED_SQUARE, thenClick },
  );
  await page.waitForTimeout(500);
}

test('a pasted image file is inserted into the editor', async ({ page }) => {
  await pasteImageFile(page);

  await expect(page.locator('.rtf-content img[src^="data:image/png"]')).toHaveCount(1);
});

for (const button of ['Make Read-only', 'Disable Editor']) {
  test(`an editor changed with "${button}" while a pasted image file is read takes no image`, async ({ page }) => {
    await pasteImageFile(page, button);

    await expect(page.locator('.rtf-content img')).toHaveCount(0);
    await expect(page.locator('.demo-container pre').first()).not.toContainText('<img');
  });
}
