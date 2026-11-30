import { type BrowserContext, type Locator, type Page } from '@playwright/test';

import { menuEntered } from './test';

// opens the menu of a Vuetify select and clicks the option whose whole text is `option`, ignoring case
export async function chooseOption(page: Page, field: Locator, option: string) {
  await field.click();
  await menuEntered(page);
  await page.locator('.v-overlay-container .v-list-item', { hasText: new RegExp(`^${option}$`, 'i') }).click();
}

export async function openDensityDemo(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto('/examples/density');
}

// sets the variant of every field in the density demo
export async function chooseDensityVariant(page: Page, variant: string) {
  await chooseOption(page, page.locator('.density-demo .v-field').first(), variant);
}

// clicks `selector` and returns the native file chooser it opens
export async function openFileChooser(page: Page, selector: string) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(selector)]);
  return chooser;
}

type TestFile = { name: string; type: string; base64?: string; text?: string };

// a DataTransfer holding one file; the content is `base64` decoded, or `text`
async function fileTransfer(page: Page, file: TestFile) {
  return page.evaluateHandle(({ name, type, base64, text }) => {
    const content = base64 === undefined ? (text ?? '') : Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([content], name, { type }));
    return dt;
  }, file);
}

// dispatches a drag event of `type` carrying one file on `target`
export async function dragFile(page: Page, target: Locator, type: 'dragenter' | 'dragover', file: TestFile) {
  await target.dispatchEvent(type, { dataTransfer: await fileTransfer(page, file) });
}

// dispatches a drop of one file on `target`
export async function dropFile(page: Page, target: Locator, file: TestFile) {
  await target.dispatchEvent('drop', { dataTransfer: await fileTransfer(page, file) });
}

// focuses `target` and dispatches a paste whose clipboard holds one file
export async function pasteFile(page: Page, target: Locator, file: TestFile) {
  const clipboardData = await fileTransfer(page, file);
  await target.evaluate((el, clipboardData) => {
    (el as HTMLElement).focus();
    // Firefox ignores the clipboardData option of the ClipboardEvent constructor
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: clipboardData });
    el.dispatchEvent(event);
  }, clipboardData);
}

// focuses `target` and dispatches a paste whose clipboard holds `data` as `type`
export async function pasteData(target: Locator, type: string, data: string) {
  await target.evaluate(
    (el, { type, data }) => {
      (el as HTMLElement).focus();
      const clipboardData = new DataTransfer();
      clipboardData.setData(type, data);
      // Firefox ignores the clipboardData option of the ClipboardEvent constructor
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      el.dispatchEvent(event);
    },
    { type, data },
  );
}

// lets the page read and write the async clipboard: Chromium needs the permissions granted, Firefox under Playwright
// allows it without a prompt and has no clipboard permissions to grant
export async function allowClipboard(context: BrowserContext, browserName: string) {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
}
