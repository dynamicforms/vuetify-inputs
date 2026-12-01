import { type Page } from '@playwright/test';

import { expect, test } from './test';

// The file field, the image field and an action over a backend that answers at once, on the next macrotask, after
// 1500 ms, or with a rejection (docs/e2e/response-timing.md); every scenario runs with every timing.

const TIMINGS = ['immediate', 'macrotask', 'delayed', 'rejected', 'rejected later'] as const;
type Timing = (typeof TIMINGS)[number];
const DELAYED_MS = 1500;
const rejects = (timing: Timing) => timing.startsWith('rejected');
const answersLate = (timing: Timing) => timing === 'delayed' || timing === 'rejected later';

const textFile = (name: string) => ({ name, mimeType: 'text/plain', buffer: Buffer.from('hello world') });
// a valid, decodable 1x1 PNG
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const pngFile = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.from(PNG_BASE64, 'base64') });

async function openPage(page: Page, timing: Timing) {
  await page.goto(`/e2e/response-timing?timing=${encodeURIComponent(timing)}`);
  await page.waitForFunction(() => !!(document.querySelector('#app') as { __vue_app__?: unknown } | null)?.__vue_app__);
  await expect(page.locator('.response-timing-name')).toHaveText(timing);
}

const fileField = (page: Page) => page.locator('.df-input-wrapper').first();
const fileValue = (page: Page) => page.locator('.file-value');
const imageValue = (page: Page) => page.locator('.image-value');
const progress = (page: Page) => page.getByRole('progressbar', { name: 'Uploading' });
// waits until every answer the backend gives with any timing has arrived
const allAnswered = (page: Page) => page.waitForTimeout(DELAYED_MS + 500);

for (const timing of TIMINGS) {
  test.describe(`backend answering ${timing}`, () => {
    test.beforeEach(async ({ page }) => openPage(page, timing));

    test('a picked file is uploaded and shown, or the field keeps its file; clearing empties it', async ({
      page,
    }) => {
      await page.locator('.df-input-wrapper input[type="file"]').first().setInputFiles(textFile('notes.txt'));
      if (answersLate(timing)) await expect(progress(page)).toBeVisible();
      await allAnswered(page);

      await expect(progress(page)).toHaveCount(0);
      if (rejects(timing)) {
        await expect(fileValue(page)).toHaveText('contracts/existing.pdf');
        await expect(fileField(page)).toContainText('contracts/existing.pdf');
      } else {
        await expect(fileValue(page)).toHaveText('upload-1');
        await expect(fileField(page)).toContainText('notes.txt');
      }

      await page.getByRole('button', { name: 'Clear Document' }).click();
      await expect(fileValue(page)).toHaveText('No file');
      await allAnswered(page);
      await expect(fileValue(page)).toHaveText('No file');
      await expect(fileField(page)).not.toContainText('notes.txt');
      await expect(fileField(page)).not.toContainText('contracts/existing.pdf');
    });

    test('the download button downloads the file the backend names, or nothing when it fails', async ({ page }) => {
      const downloads: string[] = [];
      page.on('download', (download) => downloads.push(download.suggestedFilename()));

      await page.getByRole('button', { name: 'Download file' }).click();
      await allAnswered(page);

      expect(downloads).toEqual(rejects(timing) ? [] : ['existing.pdf']);
    });

    test('a picked image is uploaded and shown, or the field stays empty', async ({ page }) => {
      await page.locator('.df-image-native-input').setInputFiles(pngFile('picture.png'));
      if (answersLate(timing)) await expect(progress(page)).toBeVisible();
      await allAnswered(page);

      await expect(progress(page)).toHaveCount(0);
      if (rejects(timing)) {
        await expect(imageValue(page)).toHaveText('No image');
        await expect(page.locator('.df-image-placeholder')).toBeVisible();
      } else {
        await expect(imageValue(page)).toHaveText(/^blob:/);
        await expect(page.locator('.df-image-preview img')).toHaveAttribute('src', /^blob:/);
      }
    });

    test('an action runs once per click and its button is ready again once the backend answers', async ({ page }) => {
      const save = page.getByRole('button', { name: 'Save' });

      await save.click();
      if (answersLate(timing)) {
        await expect(save).toBeDisabled();
        await save.click({ force: true });
      }
      await allAnswered(page);

      await expect(save).toBeEnabled();
      await expect(page.locator('.save-runs')).toHaveText(rejects(timing) ? 'Saved 0 times' : 'Saved 1 times');
      await save.click();
      await allAnswered(page);
      await expect(page.locator('.save-runs')).toHaveText(rejects(timing) ? 'Saved 0 times' : 'Saved 2 times');
    });
  });
}

test('an image field disabled while the browser reads the clipboard takes no image', async ({ page }) => {
  // the browser answers the clipboard read after its permission prompt, here after 1500 ms
  await page.addInitScript(
    ({ base64, ms }) => {
      const blob = new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/png' });
      const item = { types: ['image/png'], getType: async () => blob };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { read: () => new Promise((resolve) => setTimeout(() => resolve([item]), ms)) },
      });
    },
    { base64: PNG_BASE64, ms: DELAYED_MS },
  );
  await openPage(page, 'immediate');

  await page.getByRole('button', { name: 'Paste image from clipboard' }).click();
  await page.getByRole('button', { name: 'Disable fields' }).click();
  await allAnswered(page);

  await expect(progress(page)).toHaveCount(0);
  await expect(imageValue(page)).toHaveText('No image');
});
