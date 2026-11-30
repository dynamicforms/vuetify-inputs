import { expect, type Page, test } from "./test";

// A select inside a dialog on /e2e/select-dialog, followed by another field: Tab with the menu open picks the
// highlighted option and moves the focus to the next field in the dialog.

const dialog = (page: Page) => page.locator(".v-dialog .v-overlay__content");
const field = (page: Page, label: string) =>
  dialog(page)
    .locator(".v-input", { has: page.getByText(label, { exact: true }) })
    .first();
const textInput = (page: Page, label: string) =>
  field(page, label).locator('input:not([type="hidden"])').first();
const menu = (page: Page) =>
  page.locator(".v-overlay-container .v-autocomplete__content");

async function openDialog(page: Page) {
  await page.goto("/e2e/select-dialog");
  await page.getByRole("button", { name: "Open the dialog" }).click();
  await expect(textInput(page, "Country")).toBeVisible();
}

test.describe("select in a dialog", () => {
  test("Tab on the first match of typed text picks it and moves the focus to the next field in the dialog", async ({
    page,
  }) => {
    await openDialog(page);
    const country = textInput(page, "Country");

    await country.click();
    await page.keyboard.type("Slo");
    await expect(menu(page).getByRole("option")).toHaveText(["Slovenia"]);
    await page.keyboard.press("Tab");

    await expect(textInput(page, "Notes")).toBeFocused();
    await expect(menu(page)).toHaveCount(0);
    await expect(field(page, "Country").locator(".v-chip")).toHaveText(["Slovenia"]);
    await page.waitForTimeout(300);
    await expect(textInput(page, "Notes")).toBeFocused();
    await expect(dialog(page)).toBeVisible();
  });

  test("Tab on an option focused with the arrows picks it and moves the focus to the next field in the dialog", async ({
    page,
  }) => {
    await openDialog(page);
    const country = textInput(page, "Country");

    await country.click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("option", { name: "Croatia" })).toBeFocused();
    await page.keyboard.press("Tab");

    await expect(textInput(page, "Notes")).toBeFocused();
    await expect(field(page, "Country").locator(".v-chip")).toHaveText(["Croatia"]);
    await page.keyboard.type("By train");
    await expect(textInput(page, "Notes")).toHaveValue("By train");
  });
});
