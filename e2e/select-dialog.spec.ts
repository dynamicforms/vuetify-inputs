import { expect, menuEntered, type Page, test } from "./test";

// Selects inside a dialog on /e2e/select-dialog, with a field behind the dialog: Tab with the menu open picks the
// highlighted option and the focus moves to the next field in the dialog; after the dialog's last field it wraps to the
// dialog's first element.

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
    await menuEntered(page);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("option", { name: "Croatia" })).toBeFocused();
    await page.keyboard.press("Tab");

    await expect(textInput(page, "Notes")).toBeFocused();
    await expect(field(page, "Country").locator(".v-chip")).toHaveText(["Croatia"]);
    await page.keyboard.type("By train");
    await expect(textInput(page, "Notes")).toHaveValue("By train");
  });

  test("Tab on the last field of the dialog picks the option and the focus wraps to the dialog's first element", async ({
    page,
  }) => {
    await openDialog(page);
    const transport = textInput(page, "Transport");
    const close = dialog(page).getByRole("button", { name: "Close" });

    await transport.click();
    await page.keyboard.type("Tra");
    await expect(menu(page).getByRole("option")).toHaveText(["Train"]);
    await page.keyboard.press("Tab");

    await expect(close).toBeFocused();
    await expect(menu(page)).toHaveCount(0);
    await expect(field(page, "Transport").locator(".v-chip")).toHaveText(["Train"]);
    await page.waitForTimeout(300);
    await expect(close).toBeFocused();
    await expect(dialog(page)).toBeVisible();
  });

  test("Tab from an option of the last field wraps to the dialog's first element", async ({ page }) => {
    await openDialog(page);
    const transport = textInput(page, "Transport");

    await transport.click();
    await menuEntered(page);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("option", { name: "Car" })).toBeFocused();
    await page.keyboard.press("Tab");

    await expect(dialog(page).getByRole("button", { name: "Close" })).toBeFocused();
    await expect(field(page, "Transport").locator(".v-chip")).toHaveText(["Car"]);
  });

  test("Tab with the menu open passes the clear button; with the menu closed it reaches it", async ({ page }) => {
    await openDialog(page);
    const country = textInput(page, "Country");
    const clear = field(page, "Country").getByRole("button", { name: "Clear Country" });

    await country.click();
    await page.keyboard.type("Ita");
    await page.keyboard.press("Enter");
    await expect(clear).toBeVisible();

    await page.keyboard.type("Aus");
    await expect(menu(page).getByRole("option")).toHaveText(["Austria"]);
    await page.keyboard.press("Tab");
    await expect(textInput(page, "Notes")).toBeFocused();
    await expect(field(page, "Country").locator(".v-chip")).toHaveText(["Austria"]);

    await country.focus();
    await expect(menu(page)).toHaveCount(0);
    await expect(clear).not.toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
  });

  test("Close closes the dialog and the field behind it takes input", async ({ page }) => {
    await openDialog(page);

    await dialog(page).getByRole("button", { name: "Close" }).click();
    await expect(dialog(page)).toBeHidden();

    const behind = page.getByRole("textbox", { name: "Behind the dialog" });
    await behind.fill("Ljubljana");
    await expect(behind).toHaveValue("Ljubljana");
  });
});
