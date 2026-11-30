import { readFile } from "node:fs/promises";

import { type Page } from "@playwright/test";

import { expect, test } from "./test";

import { dropFile, openFileChooser, pasteFile } from "./helpers";

// Scenario tests for df-file and df-image that work the fields the way a user does - pick, drop, paste, clear,
// download, Tab around, click away - and check what the user sees after every step, not only after the first one.

const UPLOAD_TIMEOUT = 15000;

const textFile = (name: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from("hello world"),
});
// a valid, decodable 1x1 PNG
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const pngFile = (name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(PNG_BASE64, "base64"),
});

// waits until the server-rendered page is hydrated: before that, focus and key presses reach markup Vue replaces
async function waitForHydration(page: Page) {
  await page.waitForFunction(
    () =>
      !!(document.querySelector("#app") as { __vue_app__?: unknown } | null)
        ?.__vue_app__,
  );
}

// clicks an empty spot of the page, away from every field
async function clickOutside(page: Page) {
  await page.locator(".VPDoc h1").first().click();
}

test.describe("df-file", () => {
  const INITIAL = "contracts/existing-agreement.pdf";

  test.beforeEach(async ({ page }) => {
    await page.goto("/examples/df-file");
    await page.waitForSelector(".df-input-wrapper");
    await waitForHydration(page);
  });

  const boundValue = (page: Page) => page.locator(".demo-container pre");
  const fileInput = (page: Page) =>
    page.locator('.df-input-wrapper input[type="file"]');
  const pickedFile = (page: Page) =>
    page.locator(".df-input-wrapper .v-field__input");
  // the identifier the field holds while no file is picked, shown in place of a picked file
  const storedName = (page: Page) =>
    page.locator(
      ".df-input-wrapper .v-field-label:not(.v-field-label--floating)",
    );
  const clearButton = (page: Page) =>
    page.getByRole("button", { name: "Clear Upload Document" });
  const downloadButton = (page: Page) =>
    page.getByRole("button", { name: "Download file" });

  test("a file picked in the dialog uploads with progress and stays in the field after blur, Tab and re-focus", async ({
    page,
  }) => {
    await expect(storedName(page)).toHaveText(INITIAL);
    await expect(downloadButton(page)).toBeVisible();

    const chooser = await openFileChooser(page, ".df-input-wrapper");
    await chooser.setFiles(textFile("sample.txt"));

    await expect(
      page.getByRole("progressbar", { name: "Uploading" }),
    ).toBeVisible();
    await expect(boundValue(page)).toHaveText(/^file-\d+-sample\.txt$/, {
      timeout: UPLOAD_TIMEOUT,
    });
    await expect(
      page.getByRole("progressbar", { name: "Uploading" }),
    ).toHaveCount(0);
    await expect(pickedFile(page)).toContainText("sample.txt (11 B)");
    await expect(page.locator(".demo-container li")).toHaveText([
      "sample.txt (11 Bytes)",
    ]);
    const uploaded = await boundValue(page).textContent();

    await clickOutside(page);
    await expect(pickedFile(page)).toContainText("sample.txt (11 B)");
    await expect(boundValue(page)).toHaveText(uploaded!);

    await fileInput(page).focus();
    await expect(fileInput(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(clearButton(page)).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(fileInput(page)).toBeFocused();
    // keys that edit a text field do nothing to a file field
    await page.keyboard.press("Escape");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    await clickOutside(page);

    await expect(fileInput(page)).not.toBeFocused();
    await expect(pickedFile(page)).toContainText("sample.txt (11 B)");
    await expect(boundValue(page)).toHaveText(uploaded!);
  });

  test("Enter on the focused field opens the dialog, and a cancelled dialog keeps the stored file", async ({
    page,
  }) => {
    // the listener is in place before the key press: a dialog opened before Playwright intercepts it is lost
    const chooser = page.waitForEvent("filechooser");
    await fileInput(page).focus();
    await expect(fileInput(page)).toBeFocused();
    await page.keyboard.press("Enter");
    expect((await chooser).isMultiple()).toBe(false);

    // the user closes the dialog without choosing a file: no change event reaches the input
    await clickOutside(page);

    await expect(storedName(page)).toHaveText(INITIAL);
    await expect(boundValue(page)).toHaveText(INITIAL);
    await expect(downloadButton(page)).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: "Uploading" }),
    ).toHaveCount(0);
  });

  test("clearing, dropping and pasting a file, with blur after each step", async ({
    page,
  }) => {
    await clearButton(page).click();

    await expect(boundValue(page)).toHaveText("No file uploaded");
    await expect(fileInput(page)).toBeFocused();
    await expect(clearButton(page)).toHaveCount(0);
    await expect(downloadButton(page)).toHaveCount(0);
    await clickOutside(page);
    await expect(boundValue(page)).toHaveText("No file uploaded");
    await expect(page.locator(".df-input-wrapper")).not.toContainText(INITIAL);

    await dropFile(page, fileInput(page), {
      name: "dropped.txt",
      type: "text/plain",
      text: "dropped",
    });
    await expect(boundValue(page)).toHaveText(/^file-\d+-dropped\.txt$/, {
      timeout: UPLOAD_TIMEOUT,
    });
    await expect(pickedFile(page)).toContainText("dropped.txt");
    await clickOutside(page);
    await expect(pickedFile(page)).toContainText("dropped.txt");
    await expect(boundValue(page)).toHaveText(/^file-\d+-dropped\.txt$/);
    await expect(clearButton(page)).toBeVisible();

    await pasteFile(page, fileInput(page), {
      name: "pasted.txt",
      type: "text/plain",
      text: "pasted",
    });
    await expect(boundValue(page)).toHaveText(/^file-\d+-pasted\.txt$/, {
      timeout: UPLOAD_TIMEOUT,
    });
    await expect(pickedFile(page)).toContainText("pasted.txt");
    await clickOutside(page);
    await expect(pickedFile(page)).toContainText("pasted.txt");
    await expect(boundValue(page)).toHaveText(/^file-\d+-pasted\.txt$/);

    // a new pick replaces the pasted file
    const chooser = await openFileChooser(page, ".df-input-wrapper");
    await chooser.setFiles(textFile("picked.txt"));
    await expect(boundValue(page)).toHaveText(/^file-\d+-picked\.txt$/, {
      timeout: UPLOAD_TIMEOUT,
    });
    await clickOutside(page);
    await expect(pickedFile(page)).toContainText("picked.txt");
    await expect(pickedFile(page)).not.toContainText("pasted.txt");
  });

  test("the download button downloads the stored file and is reachable with Tab", async ({
    page,
  }) => {
    const download = page.waitForEvent("download");
    await downloadButton(page).click();
    const downloaded = await download;
    expect(downloaded.suggestedFilename()).toBe("existing-agreement.pdf");
    expect(await readFile(await downloaded.path(), "utf8")).toContain(
      `This is a mock download standing in for: ${INITIAL}`,
    );
    await expect(boundValue(page)).toHaveText(INITIAL);
    await expect(storedName(page)).toHaveText(INITIAL);

    await fileInput(page).focus();
    await page.keyboard.press("Tab");
    await expect(downloadButton(page)).toBeFocused();
    const keyboardDownload = page.waitForEvent("download");
    await page.keyboard.press("Enter");
    await keyboardDownload;
    await page.keyboard.press("Tab");
    await expect(clearButton(page)).toBeFocused();
  });

  test("a disabled field opens no dialog and takes no paste or drop, and works again once enabled", async ({
    page,
  }) => {
    let choosers = 0;
    page.on("filechooser", () => choosers++);
    await page.getByRole("button", { name: /disable field/i }).click();

    await expect(clearButton(page)).toHaveCount(0);
    await expect(downloadButton(page)).toBeVisible();
    await page.locator(".df-input-wrapper").click({ force: true });
    await pasteFile(page, fileInput(page), {
      name: "pasted.txt",
      type: "text/plain",
      text: "pasted",
    });
    await dropFile(page, fileInput(page), {
      name: "dropped.txt",
      type: "text/plain",
      text: "dropped",
    });
    // an upload the field took would show its progress bar by now
    await page.waitForTimeout(500);

    expect(choosers).toBe(0);
    await expect(
      page.getByRole("progressbar", { name: "Uploading" }),
    ).toHaveCount(0);
    await expect(boundValue(page)).toHaveText(INITIAL);
    await expect(storedName(page)).toHaveText(INITIAL);

    await page.getByRole("button", { name: /enable field/i }).click();
    await expect(clearButton(page)).toBeVisible();
    const chooser = await openFileChooser(page, ".df-input-wrapper");
    await chooser.setFiles(textFile("after-enable.txt"));
    await expect(boundValue(page)).toHaveText(/^file-\d+-after-enable\.txt$/, {
      timeout: UPLOAD_TIMEOUT,
    });
  });
});

test.describe("df-image", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/examples/df-image");
    await page.waitForSelector(".df-image-wrapper");
    await waitForHydration(page);
  });

  const boundValue = (page: Page) => page.locator(".demo-container pre");
  const fileInput = (page: Page) => page.locator(".df-image-native-input");
  const preview = (page: Page) => page.locator(".df-image-preview img");
  const placeholder = (page: Page) => page.locator(".df-image-placeholder");
  const clearButton = (page: Page) =>
    page.getByRole("button", { name: "Clear Profile picture" });
  const pasteButton = (page: Page) =>
    page.getByRole("button", { name: "Paste image from clipboard" });
  const downloadLink = (page: Page) =>
    page.getByRole("link", { name: "Download image" });
  const replaceButton = (page: Page) => page.locator(".df-image-replace-btn");

  // waits for the field to hold an upload other than `before`, and returns it; the preview shows it after blur
  async function expectNewUpload(page: Page, before: string | null) {
    await expect(boundValue(page)).toHaveText(/^blob:/, {
      timeout: UPLOAD_TIMEOUT,
    });
    await expect(boundValue(page)).not.toHaveText(before ?? "", {
      timeout: UPLOAD_TIMEOUT,
    });
    const value = (await boundValue(page).textContent())!;
    await clickOutside(page);
    await expect(preview(page)).toBeVisible();
    await expect(preview(page)).toHaveAttribute("src", /^blob:/);
    await expect(boundValue(page)).toHaveText(value);
    await expect(placeholder(page)).toHaveCount(0);
    return value;
  }

  test("an image picked in the dialog stays in the field after blur, Tab and re-focus", async ({
    page,
  }) => {
    await expect(preview(page)).toHaveAttribute("src", /^data:image\/svg/);
    const initial = await boundValue(page).textContent();

    const chooser = await openFileChooser(page, ".df-image-preview-label");
    await chooser.setFiles(pngFile("first.png"));
    const uploaded = await expectNewUpload(page, initial);

    await fileInput(page).focus();
    await page.keyboard.press("Tab");
    await expect(pasteButton(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(downloadLink(page)).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(fileInput(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    await clickOutside(page);

    await expect(boundValue(page)).toHaveText(uploaded);
    await expect(preview(page)).toBeVisible();
    await expect(replaceButton(page)).toBeVisible();
    await expect(clearButton(page)).toBeVisible();
  });

  // one file dialog per test: in Firefox under Playwright a second file dialog for the same input, opened by a click
  // or by Enter, now and then never reaches the filechooser event
  test("Enter on the focused field replaces the image", async ({ page }) => {
    const initial = await boundValue(page).textContent();
    // the listener is in place before the key press: a dialog opened before Playwright intercepts it is lost
    const chooser = page.waitForEvent("filechooser");
    await fileInput(page).focus();
    await expect(fileInput(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await (await chooser).setFiles(pngFile("by-keyboard.png"));
    await expectNewUpload(page, initial);
  });

  test("the replace button replaces the image", async ({ page }) => {
    const initial = await boundValue(page).textContent();
    const chooser = await openFileChooser(page, ".df-image-replace-btn");
    await chooser.setFiles(pngFile("by-button.png"));
    await expectNewUpload(page, initial);
  });

  test("the image is replaced twice on the same field: through the file dialog, then through the input", async ({
    page,
  }) => {
    const initial = await boundValue(page).textContent();
    const initialSrc = await preview(page).getAttribute("src");

    const chooser = await openFileChooser(page, ".df-image-replace-btn");
    await chooser.setFiles(pngFile("first.png"));
    const first = await expectNewUpload(page, initial);
    const firstSrc = await preview(page).getAttribute("src");
    expect(firstSrc).not.toBe(initialSrc);

    // the second file goes straight to the input,: a second file dialog is unreliable in Firefox
    await fileInput(page).setInputFiles(pngFile("second.png"));
    await expectNewUpload(page, first);
    await expect(preview(page)).not.toHaveAttribute("src", firstSrc!);
  });

  test("a dropped non-image is rejected, a dropped and a pasted image replace the current one", async ({
    page,
  }) => {
    const initial = (await boundValue(page).textContent())!;

    await dropFile(page, page.locator(".df-image-wrapper"), {
      name: "notes.txt",
      type: "text/plain",
      text: "notes",
    });
    await page.waitForTimeout(500);
    await clickOutside(page);
    await expect(boundValue(page)).toHaveText(initial);
    await expect(preview(page)).toHaveAttribute("src", /^data:image\/svg/);

    await dropFile(page, page.locator(".df-image-wrapper"), {
      name: "drop.png",
      type: "image/png",
      base64: PNG_BASE64,
    });
    const dropped = await expectNewUpload(page, initial);
    await expect(page.locator(".df-image-wrapper")).not.toHaveClass(
      /df-image-dragging/,
    );

    await pasteFile(page, fileInput(page), {
      name: "paste.png",
      type: "image/png",
      base64: PNG_BASE64,
    });
    await expectNewUpload(page, dropped);
  });

  test("clearing shows the drop zone, and picking from it fills the field again", async ({
    page,
  }) => {
    await clearButton(page).click();

    await expect(boundValue(page)).toHaveText("No image uploaded");
    await expect(fileInput(page)).toBeFocused();
    await clickOutside(page);
    await expect(placeholder(page)).toBeVisible();
    await expect(preview(page)).toHaveCount(0);
    await expect(downloadLink(page)).toHaveCount(0);
    await expect(replaceButton(page)).toHaveCount(0);
    await expect(clearButton(page)).toHaveCount(0);

    const chooser = await openFileChooser(page, ".df-image-placeholder");
    await chooser.setFiles(pngFile("again.png"));
    await expectNewUpload(page, null);
    await expect(downloadLink(page)).toBeVisible();
  });

  test("the paste button uploads the clipboard image, and the download link downloads it", async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "clipboard permissions can only be granted in Chromium",
    );
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const initial = await boundValue(page).textContent();
    await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      await navigator.clipboard.write([
        new ClipboardItem({
          "image/png": new Blob([bytes], { type: "image/png" }),
        }),
      ]);
    }, PNG_BASE64);

    await pasteButton(page).click();
    const pasted = await expectNewUpload(page, initial);

    const download = page.waitForEvent("download");
    await downloadLink(page).click();
    expect((await download).suggestedFilename()).toMatch(/\.png$/);
    await expect(boundValue(page)).toHaveText(pasted);
  });

  test("a disabled field opens no dialog, takes no drop and hides its edit buttons, and works again once enabled", async ({
    page,
  }) => {
    let choosers = 0;
    page.on("filechooser", () => choosers++);
    const initial = (await boundValue(page).textContent())!;
    await page.getByRole("button", { name: /disable field/i }).click();

    await expect(replaceButton(page)).toHaveCount(0);
    await expect(pasteButton(page)).toHaveCount(0);
    await expect(clearButton(page)).toHaveCount(0);
    await expect(downloadLink(page)).toBeVisible();
    await page.locator(".df-image-preview-label").click({ force: true });
    await dropFile(page, page.locator(".df-image-wrapper"), {
      name: "drop.png",
      type: "image/png",
      base64: PNG_BASE64,
    });
    await pasteFile(page, fileInput(page), {
      name: "paste.png",
      type: "image/png",
      base64: PNG_BASE64,
    });
    await page.waitForTimeout(500);

    expect(choosers).toBe(0);
    await expect(page.locator(".df-image-wrapper")).not.toHaveClass(
      /df-image-dragging/,
    );
    await expect(boundValue(page)).toHaveText(initial);
    await expect(preview(page)).toHaveAttribute("src", /^data:image\/svg/);

    await page.getByRole("button", { name: /enable field/i }).click();
    await expect(replaceButton(page)).toBeVisible();
    const chooser = await openFileChooser(page, ".df-image-replace-btn");
    await chooser.setFiles(pngFile("after-enable.png"));
    await expectNewUpload(page, initial);
  });
});
