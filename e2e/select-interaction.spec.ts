import { expect, type Locator, menuEntered, type Page, test } from "./test";

import {
  demo as ajaxDemo,
  FETCH,
  MIN_QUERY_TEXT,
  minimumQueryCheckbox,
} from "./df-select-ajax-demo";

// Scenario tests of df-select as a user works with it in a form: every value is checked again after the user leaves
// the field (click elsewhere, Tab) and comes back, not only right after the pick.

const menu = (page: Page) =>
  page.locator(".v-overlay-container .v-overlay--active");
// the menu's overlay content; it leaves the DOM once the menu's close transition has ended
const menuOverlay = (page: Page) =>
  page.locator(".v-overlay-container .v-autocomplete__content");
const option = (page: Page, name: string | RegExp) =>
  menu(page).getByRole("option", {
    name: typeof name === "string" ? new RegExp(`^${name}$`) : name,
  });
// The menu's overlay has left the DOM by the time the key press returns: the menu closes without a transition. One
// query, not retried.
async function expectMenuGoneAtOnce(page: Page) {
  expect(await menuOverlay(page).count()).toBe(0);
}
const textInput = (select: Locator) =>
  select.locator('input:not([type="hidden"])');
const chips = (select: Locator) => select.locator(".v-chip");

// until it renders in the browser, a select is a read-only text field without the v-autocomplete class
async function rendered(select: Locator): Promise<Locator> {
  await expect(select).toHaveClass(/v-autocomplete|v-combobox/);
  return select;
}

// the user clicks on the card title of the demo, outside of every field, at its left edge, which an open menu that
// opens upwards from a field does not cover
async function clickElsewhere(container: Locator) {
  await container.locator(".v-card-title").first().click({ position: { x: 4, y: 10 } });
}

// every console warning and error, and every uncaught error, of the page from now on
function collectWarnings(page: Page): string[] {
  const messages: string[] = [];
  page.on("console", (message) => {
    // Firefox's notice about scroll-linked positioning is a browser performance hint, not a warning of the page
    if (message.text().includes("scroll-linked positioning effect")) return;
    if (message.type() === "warning" || message.type() === "error") {
      messages.push(message.text());
    }
  });
  page.on("pageerror", (error) => messages.push(error.message));
  return messages;
}

async function expectLeft(select: Locator) {
  await expect(select).not.toHaveClass(/v-input--focused/);
  await expect(textInput(select)).toHaveAttribute("aria-expanded", "false");
}

// "Basic example": a multiple select of fruits, Cherry chosen
const basicDemo = (page: Page) =>
  page.locator(".demo-container", { has: page.getByText("Basic example") });
const fruitSelect = (page: Page) => basicDemo(page).locator(".v-input").first();
const fruitValue = (page: Page) =>
  basicDemo(page)
    .locator("div", { has: page.getByText("Selected value:") })
    .last();

// "Person Form": a single select of countries bound to a required vue-forms field, Slovenia chosen
const personDemo = (page: Page) =>
  page.locator(".demo-container", { has: page.getByText("Person Form") });
const countrySelect = (page: Page) =>
  personDemo(page)
    .locator(".v-input")
    .filter({ has: page.getByText("Country", { exact: true }) })
    .first();
const countryValue = async (page: Page) =>
  JSON.parse(await personDemo(page).locator("pre.demo-output").innerText())
    .country ?? null;

// "Dynamic options loading": a select with fetchChoices; the fake server answers after 3000 ms
const languageSelect = (page: Page) =>
  ajaxDemo(page)
    .locator(".v-input")
    .filter({ has: page.getByText("Programming languages", { exact: true }) })
    .first();
const languageValue = (page: Page) =>
  ajaxDemo(page)
    .locator("div", { has: page.getByText("Selected value:") })
    .last();
const NO_LANGUAGE = /^\s*Selected value:\s*$/;
const ajaxCheckbox = (page: Page, name: string) =>
  ajaxDemo(page).getByRole("checkbox", { name });

async function openSelectPage(page: Page) {
  await page.goto("/examples/df-select");
  await rendered(fruitSelect(page));
  await rendered(countrySelect(page));
  await rendered(languageSelect(page));
}

// waits for the fetch the select makes while it is set up, so that a later fetch is the user's
async function openLanguages(page: Page) {
  await openSelectPage(page);
  await page.waitForTimeout(3500);
}

test.describe("multiple select with static choices", () => {
  test("mouse picks stay chosen after clicking elsewhere, re-opening and leaving with Tab", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = fruitSelect(page);
    await expect(chips(select)).toHaveText(["Cherry"]);

    await select.locator(".v-field").click();
    await menuEntered(page);
    await option(page, "Apple").click();
    await menuEntered(page);
    await option(page, "Banana").click();
    await expect(chips(select)).toHaveText(["Apple", "Banana", "Cherry"]);
    await clickElsewhere(basicDemo(page));
    await expectLeft(select);
    await expect(chips(select)).toHaveText(["Apple", "Banana", "Cherry"]);
    await expect(fruitValue(page)).toContainText("apple");
    await expect(fruitValue(page)).toContainText("banana");
    await expect(fruitValue(page)).toContainText("cherry");

    await select.locator(".v-field").click();
    for (const fruit of ["Apple", "Banana", "Cherry"]) {
      await expect(option(page, fruit)).toHaveAttribute(
        "aria-selected",
        "true",
      );
    }
    await expect(option(page, "Durian")).toHaveAttribute(
      "aria-selected",
      "false",
    );
    await menuEntered(page);
    await option(page, "Cherry").click();
    await expect(chips(select)).toHaveText(["Apple", "Banana"]);

    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(textInput(select)).toBeFocused();
    const clear = select.getByRole("button", {
      name: "Clear Choose your fruit",
    });
    await expect(clear).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
    await page.keyboard.press("Tab");
    await expectLeft(select);
    await expect(chips(select)).toHaveText(["Apple", "Banana"]);
    await expect(fruitValue(page)).not.toContainText("cherry");
  });

  test("a keyboard user filters, picks with Enter, leaves with Tab and comes back with Shift+Tab", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = fruitSelect(page);
    const input = textInput(select);

    await input.focus();
    await page.keyboard.type("ban");
    await expect(menu(page).getByRole("option")).toHaveText(["Banana"]);
    await page.keyboard.press("Enter");
    await expect(chips(select)).toHaveText(["Banana", "Cherry"]);
    await expect(input).toHaveValue("");

    await page.keyboard.type("du");
    await page.keyboard.press("ArrowDown");
    await expect(option(page, "Durian")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(chips(select)).toHaveText(["Banana", "Cherry", "Durian"]);

    // focus is on Durian, already chosen: Tab closes the menu and leaves the field, past its clear button
    await expect(option(page, "Durian")).toBeFocused();
    await page.keyboard.press("Tab");
    await expectMenuGoneAtOnce(page);
    await expectLeft(select);
    const clear = select.getByRole("button", {
      name: "Clear Choose your fruit",
    });
    await expect(chips(select)).toHaveText(["Banana", "Cherry", "Durian"]);
    // the clear button returns to the tab order once the menu has closed
    await expect(clear).not.toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("Shift+Tab");
    await expect(clear).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(input).toBeFocused();
    await expect(chips(select)).toHaveText(["Banana", "Cherry", "Durian"]);
    await clickElsewhere(basicDemo(page));
    await expect(chips(select)).toHaveText(["Banana", "Cherry", "Durian"]);
    await expect(fruitValue(page)).toContainText("durian");
  });

  test("ArrowDown opens the menu on an option, Enter toggles it, Escape closes the menu and keeps the value", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = fruitSelect(page);
    const input = textInput(select);
    const options = menu(page).getByRole("option");

    await input.focus();
    await page.keyboard.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    const focusedIndex = () =>
      options.evaluateAll((items) =>
        items.findIndex((item) => item.contains(document.activeElement)),
      );
    await expect.poll(focusedIndex).toBeGreaterThanOrEqual(0);
    const first = await focusedIndex();
    await page.keyboard.press("ArrowDown");
    await expect.poll(focusedIndex).toBe(first + 1);
    const picked = (await options.nth(first + 1).innerText()).trim();
    const wasSelected =
      (await options.nth(first + 1).getAttribute("aria-selected")) === "true";

    await page.keyboard.press("Enter");
    await expect(options.nth(first + 1)).toHaveAttribute(
      "aria-selected",
      wasSelected ? "false" : "true",
    );
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowUp");
    await expect.poll(focusedIndex).toBe(first);

    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(input).toBeFocused();
    await clickElsewhere(basicDemo(page));
    if (wasSelected)
      await expect(chips(select).filter({ hasText: picked })).toHaveCount(0);
    else await expect(chips(select).filter({ hasText: picked })).toHaveCount(1);
  });

  test("Backspace removes the last chip, text that matches nothing is dropped when the user leaves", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = fruitSelect(page);
    const input = textInput(select);

    await select.locator(".v-field").click();
    await menuEntered(page);
    await option(page, "Apple").click();
    await menuEntered(page);
    await option(page, "Durian").click();
    await page.keyboard.press("Escape");
    await expect(chips(select)).toHaveText(["Apple", "Cherry", "Durian"]);

    // the first Backspace marks the last chip, the second removes it
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await expect(chips(select)).toHaveText(["Apple", "Cherry"]);
    await expect(fruitValue(page)).not.toContainText("durian");

    await page.keyboard.type("zzz");
    await expect(menu(page).getByText("No choices")).toBeVisible();
    await clickElsewhere(basicDemo(page));
    await expectLeft(select);
    await expect(input).toHaveValue("");
    await expect(chips(select)).toHaveText(["Apple", "Cherry"]);
  });

  test("a chip close button and the clear button change the value; a pick after clearing stays", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = fruitSelect(page);

    await select.locator(".v-field").click();
    await menuEntered(page);
    await option(page, "Apple").click();
    await clickElsewhere(basicDemo(page));
    await select.getByRole("button", { name: "Remove Apple" }).click();
    await expect(chips(select)).toHaveText(["Cherry"]);
    await clickElsewhere(basicDemo(page));
    await expect(chips(select)).toHaveText(["Cherry"]);

    await select.locator(".v-field").hover();
    await select
      .getByRole("button", { name: "Clear Choose your fruit" })
      .click();
    await expect(chips(select)).toHaveCount(0);
    await expect(fruitValue(page)).toHaveText(/^\s*Selected value:\s*$/);
    await clickElsewhere(basicDemo(page));

    await select.locator(".v-field").click();
    await menuEntered(page);
    await option(page, "Banana").click();
    await clickElsewhere(basicDemo(page));
    await expect(chips(select)).toHaveText(["Banana"]);
    await expect(fruitValue(page)).toContainText("banana");
  });
});

test.describe("single select bound to a required field", () => {
  test("a country picked with the mouse stays after clicking elsewhere and re-opening the menu", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = countrySelect(page);
    await expect(chips(select)).toHaveText(["Slovenia"]);

    await select.locator(".v-field").click();
    await page.keyboard.type("Germ");
    await menuEntered(page);
    await option(page, "Germany").click();
    await expect(chips(select)).toHaveText(["Germany"]);
    await expect.poll(() => countryValue(page)).toBe("de");

    await clickElsewhere(personDemo(page));
    await expectLeft(select);
    await expect(chips(select)).toHaveText(["Germany"]);
    await expect.poll(() => countryValue(page)).toBe("de");
    await expect(select).not.toHaveClass(/v-input--error/);

    await select.locator(".v-field").click();
    await page.keyboard.type("Germ");
    await expect(option(page, "Germany")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.keyboard.press("Escape");
    await clickElsewhere(personDemo(page));
    await expect(chips(select)).toHaveText(["Germany"]);
  });

  test("a keyboard user tabs in, picks with the arrows and Enter, tabs out and back", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = countrySelect(page);
    const input = textInput(select);

    await personDemo(page).getByRole("checkbox", { name: "Active" }).focus();
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await page.keyboard.type("Aus");
    await expect(menu(page).getByRole("option")).toHaveText([
      "Austria",
      "Australia",
    ]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(option(page, "Australia")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(chips(select)).toHaveText(["Australia"]);
    const clear = select.getByRole("button", { name: "Clear Country" });
    await expect(clear).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(menuOverlay(page)).toHaveCount(0);
    await expect(clear).toBeFocused();
    await expect(chips(select)).toHaveText(["Australia"]);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(
      personDemo(page).getByRole("checkbox", { name: "Active" }),
    ).toBeFocused();
    await expect(chips(select)).toHaveText(["Australia"]);
    await expect.poll(() => countryValue(page)).toBe("au");
  });

  test("Tab right after Enter picks a country reaches the clear button, and the focus stays there", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = countrySelect(page);
    const input = textInput(select);
    const clear = select.getByRole("button", { name: "Clear Country" });

    await input.focus();
    await page.keyboard.type("Aus");
    await expect(menu(page).getByRole("option")).toHaveText([
      "Austria",
      "Australia",
    ]);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(chips(select)).toHaveText(["Austria"]);
    await expect(clear).toBeFocused();
    await expect(menuOverlay(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    await expect(clear).toBeFocused();
    await expect(chips(select)).toHaveText(["Austria"]);
    await expect.poll(() => countryValue(page)).toBe("at");
  });

  test("typed text and Tab pick the first match, which stays after leaving", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = countrySelect(page);

    await textInput(select).click();
    await page.keyboard.type("Ita");
    await expect(option(page, "Italy")).toBeVisible();
    await page.keyboard.press("Tab");
    await clickElsewhere(personDemo(page));
    await expect(chips(select)).toHaveText(["Italy"]);
    await expect.poll(() => countryValue(page)).toBe("it");
  });

  test("clearing shows the required error once the user leaves; a new pick removes it for good", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = countrySelect(page);

    await select.locator(".v-field").hover();
    await select.getByRole("button", { name: "Clear Country" }).click();
    await expect(chips(select)).toHaveCount(0);
    await clickElsewhere(personDemo(page));
    await expect(select).toHaveClass(/v-input--error/);
    await expect(select.locator(".v-messages")).toHaveText(
      "Please enter a value",
    );

    await textInput(select).click();
    await page.keyboard.type("Slove");
    await page.keyboard.press("Enter");
    await expect(chips(select)).toHaveText(["Slovenia"]);
    await page.keyboard.press("Tab");
    await clickElsewhere(personDemo(page));
    await expect(chips(select)).toHaveText(["Slovenia"]);
    await expect(select).not.toHaveClass(/v-input--error/);
    await expect(select.getByText("Please enter a value")).toHaveCount(0);
    await expect.poll(() => countryValue(page)).toBe("si");
  });

  test("a picked country stays when the user clicks a button of the form", async ({
    page,
  }) => {
    await openSelectPage(page);
    const select = countrySelect(page);

    await select.locator(".v-field").click();
    await page.keyboard.type("Croa");
    await menuEntered(page);
    await option(page, "Croatia").click();
    await personDemo(page)
      .getByRole("button", { name: /Disable\s+First Name/ })
      .click();
    await expect(chips(select)).toHaveText(["Croatia"]);
    await expect.poll(() => countryValue(page)).toBe("hr");
  });
});

test.describe("select with fetchChoices", () => {
  test.setTimeout(60000);

  test("a single language picked from fetched choices stays after leaving and is replaced with the keyboard", async ({
    page,
  }) => {
    await openLanguages(page);
    const select = languageSelect(page);

    await textInput(select).click();
    await page.keyboard.type("Py");
    await menuEntered(page);
    await option(page, /Python\W+Dynamically typed/).click(FETCH);
    await expect(languageValue(page)).toHaveText(/Selected value:\s*py\s*$/);
    await clickElsewhere(ajaxDemo(page));
    await expectLeft(select);
    await expect(chips(select)).toContainText("Python");
    await expect(languageValue(page)).toHaveText(/Selected value:\s*py\s*$/);

    await textInput(select).click();
    await page.keyboard.type("Ja");
    await expect(option(page, /\bJava\W+Statically typed/)).toBeVisible(FETCH);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await clickElsewhere(ajaxDemo(page));
    await expect(chips(select)).toContainText("JavaScript");
    await expect(languageValue(page)).toHaveText(/Selected value:\s*js\s*$/);
  });

  test("multiple languages picked after a minimum query stay after leaving; a chip removes one", async ({
    page,
  }) => {
    await openLanguages(page);
    const select = languageSelect(page);
    await ajaxCheckbox(page, "Multiple choice").check();
    await minimumQueryCheckbox(page).check();
    await expect(languageValue(page)).toHaveText(/Selected value:\s*\[\]\s*$/);

    await textInput(select).click();
    await page.keyboard.type("J");
    await expect(menu(page).getByText(MIN_QUERY_TEXT)).toBeVisible(FETCH);
    await page.keyboard.type("ava");
    await menuEntered(page);
    await option(page, /JavaScript\W+Dynamically typed/).click(FETCH);
    // the pick empties the search text, which is then shorter than the minimum: the user types the query again
    await page.keyboard.type("Ja");
    await menuEntered(page);
    await option(page, /\bJava\W+Statically typed/).click(FETCH);
    await clickElsewhere(ajaxDemo(page));
    await expectLeft(select);
    await expect(chips(select)).toHaveCount(2);
    await expect(languageValue(page)).toHaveText(/\[\s*"js",\s*"java"\s*\]/);

    await textInput(select).click();
    await page.keyboard.type("Go");
    await expect(option(page, /\bGo\W+Statically typed/)).toBeVisible(FETCH);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(chips(select)).toHaveCount(3);
    await select.getByRole("button", { name: /^Remove JavaScript/ }).click();
    await clickElsewhere(ajaxDemo(page));
    await expect(chips(select)).toHaveCount(2);
    await expect(languageValue(page)).toHaveText(/\[\s*"java",\s*"go"\s*\]/);
  });

  test("a single taggable select keeps a new value, a fetched choice, and typed text committed by leaving", async ({
    page,
  }) => {
    await openLanguages(page);
    await ajaxCheckbox(page, "Allow new value entry").check();
    const select = languageSelect(page);
    await rendered(select);

    await textInput(select).click();
    await page.keyboard.type("Rust");
    await page.keyboard.press("Enter");
    await expect(languageValue(page)).toHaveText(/Selected value:\s*Rust\s*$/);
    await clickElsewhere(ajaxDemo(page));
    await expect(chips(select)).toHaveText(["Rust"]);

    await textInput(select).click();
    await page.keyboard.type("Pyth");
    await menuEntered(page);
    await option(page, /Python\W+Dynamically typed/).click(FETCH);
    await page.keyboard.press("Tab");
    await expect(chips(select)).toContainText("Python");
    await expect(languageValue(page)).toHaveText(/Selected value:\s*py\s*$/);

    await page.keyboard.press("Shift+Tab");
    await expect(textInput(select)).toBeFocused();
    await page.keyboard.type("Zig");
    await clickElsewhere(ajaxDemo(page));
    await expect(chips(select)).toHaveText(["Zig"]);
    await expect(languageValue(page)).toHaveText(/Selected value:\s*Zig\s*$/);
  });

  test("a multiple taggable select adds a tag with Enter and one with Tab, and keeps both", async ({
    page,
  }) => {
    await openLanguages(page);
    await ajaxCheckbox(page, "Multiple choice").check();
    await ajaxCheckbox(page, "Allow new value entry").check();
    const select = languageSelect(page);
    await rendered(select);

    await textInput(select).click();
    await page.keyboard.type("Rust");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Elixir");
    await page.keyboard.press("Tab");
    await expect(chips(select)).toHaveText(["Rust", "Elixir"]);
    await clickElsewhere(ajaxDemo(page));
    await expect(chips(select)).toHaveText(["Rust", "Elixir"]);
    await expect(languageValue(page)).toHaveText(
      /\[\s*"Rust",\s*"Elixir"\s*\]/,
    );
  });

  test('with "Allow null" off, Backspace and Delete keep the last chip of a multiple select', async ({
    page,
  }) => {
    await openLanguages(page);
    await ajaxCheckbox(page, "Multiple choice").check();
    await ajaxCheckbox(page, "Allow null").uncheck();
    const select = languageSelect(page);

    await textInput(select).click();
    await page.keyboard.type("Ru");
    await menuEntered(page);
    await option(page, /Ruby\W+Dynamically typed/).click(FETCH);
    await page.keyboard.press("Escape");
    await expect(select.getByRole("button", { name: /^Remove/ })).toHaveCount(
      0,
    );
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    await expect(chips(select)).toHaveCount(1);
    await expect(languageValue(page)).toHaveText(/\[\s*"ruby"\s*\]/);
  });

  test('with "Allow null" off, a click, Enter or Space on the option of the last chip keeps it chosen', async ({
    page,
  }) => {
    await openLanguages(page);
    await ajaxCheckbox(page, "Multiple choice").check();
    await ajaxCheckbox(page, "Allow null").uncheck();
    const select = languageSelect(page);

    await textInput(select).click();
    await page.keyboard.type("Ru");
    const ruby = option(page, /Ruby\W+Dynamically typed/);
    await ruby.click(FETCH);
    await expect(languageValue(page)).toHaveText(/\[\s*"ruby"\s*\]/);
    await expect(ruby).toHaveAttribute("aria-selected", "true", FETCH);

    await ruby.click();
    await expect(ruby).toHaveAttribute("aria-selected", "true");
    await ruby.press("Enter");
    await expect(ruby).toHaveAttribute("aria-selected", "true");
    await ruby.press(" ");
    await expect(ruby).toHaveAttribute("aria-selected", "true");
    await expect(chips(select)).toHaveCount(1);
    await expect(chips(select)).toContainText("Ruby");
    await expect(languageValue(page)).toHaveText(/\[\s*"ruby"\s*\]/);

    await page.keyboard.press("Escape");
    await clickElsewhere(ajaxDemo(page));
    await expect(chips(select)).toHaveCount(1);
    await expect(languageValue(page)).toHaveText(/\[\s*"ruby"\s*\]/);
  });
});

test.describe("single select without allowNull", () => {
  const typeSelect = (page: Page) =>
    page
      .locator(".v-input")
      .filter({ has: page.getByText("Select Input Type", { exact: true }) })
      .first();

  // the demo's text input, whose type is the select's bound value
  const demoInput = (page: Page) =>
    page
      .locator(".v-input")
      .filter({ has: page.getByText("Input Field", { exact: true }) })
      .first()
      .locator("input");

  test("a picked input type stays after Tab and switches the demo input", async ({
    page,
  }) => {
    await page.goto("/examples/df-input");
    const select = await rendered(typeSelect(page));

    await select.locator(".v-field").click();
    await menuEntered(page);
    await option(page, "Email").click();
    await page.keyboard.press("Tab");
    await expectLeft(select);
    await expect(chips(select)).toHaveText(["Email"]);
    await expect(
      page.locator('.demo-container input[type="email"]'),
    ).toHaveCount(1);
  });

  test("Backspace and Delete on the focused select keep its value", async ({
    page,
  }) => {
    await page.goto("/examples/df-input");
    const select = await rendered(typeSelect(page));
    await expect(chips(select)).toHaveText(["Text"]);

    const input = textInput(select);
    const expectText = async () => {
      await expect(chips(select)).toHaveText(["Text"]);
      await expect(demoInput(page)).toHaveAttribute("type", "text");
    };

    await input.click();
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    await expectText();

    // the click opened the menu: Tab closes it and leaves the field
    await page.keyboard.press("Tab");
    await expectLeft(select);
    await expectText();
    await page.keyboard.press("Shift+Tab");
    await expect(input).toBeFocused();
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    await expectText();

    // typed search text deleted to empty, then one more Backspace
    await page.keyboard.type("Em");
    await expect(input).toHaveValue("Em");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await expect(input).toHaveValue("");
    await page.keyboard.press("Backspace");
    await expectText();
    await page.keyboard.press("Tab");
    await expectLeft(select);
    await expectText();
  });
});

test.describe("single select with validators", () => {
  const roleSelect = (page: Page) =>
    page
      .locator(".v-input")
      .filter({ has: page.getByText("Role", { exact: true }) })
      .first();

  test("the required error shows once the user tabs away empty and is gone after a keyboard pick", async ({
    page,
  }) => {
    await page.goto("/examples/validators");
    const select = await rendered(roleSelect(page));

    await textInput(select).click();
    await expect(select).not.toHaveClass(/v-input--error/);
    // the click opened the menu: Tab closes it and leaves the field
    await page.keyboard.press("Tab");
    await expect(select.locator(".v-messages")).toHaveText(
      "Please enter a value",
    );

    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("ArrowDown");
    await expect(option(page, "Administrator")).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(select.getByRole("button", { name: /^Clear/ })).toBeFocused();
    await page.keyboard.press("Tab");
    await expectLeft(select);
    await expect(chips(select)).toHaveText(["Administrator"]);
    await expect(select).not.toHaveClass(/v-input--error/);
  });
});

// Tab, Shift+Tab and Enter while the menu is open. The highlighted option is the option focused with the arrow keys, or
// the first match of typed text, which the menu marks as highlighted.
test.describe("keys while the menu is open", () => {
  // the menu has left at once, and the focus stays in the input once it has
  async function expectClosedInInput(page: Page, input: Locator) {
    await expectMenuGoneAtOnce(page);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await page.waitForTimeout(300);
    await expect(input).toBeFocused();
  }

  // the menu has left at once, and the focus is on the element after the field, past its own buttons, once it has
  async function expectClosedPastField(
    page: Page,
    select: Locator,
    next?: Locator,
  ) {
    await expectMenuGoneAtOnce(page);
    await expectLeft(select);
    if (next) await expect(next).toBeFocused();
    const outside = () =>
      select.evaluate(
        (el) =>
          document.activeElement !== document.body &&
          !el.contains(document.activeElement),
      );
    expect(await outside()).toBe(true);
    await page.waitForTimeout(300);
    expect(await outside()).toBe(true);
  }

  test.describe("single select", () => {
    // the element after the country field in the tab order
    const afterCountry = (page: Page) =>
      personDemo(page).getByRole("button", { name: /First Name/ });

    for (const key of ["Tab", "Enter"]) {
      test(`${key} on an option focused with the arrows picks it`, async ({
        page,
      }) => {
        await openSelectPage(page);
        const select = countrySelect(page);
        const input = textInput(select);

        await input.focus();
        await page.keyboard.type("Aus");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("ArrowDown");
        await expect(option(page, "Australia")).toBeFocused();
        await page.keyboard.press(key);
        if (key === "Tab") {
          await expectClosedPastField(page, select, afterCountry(page));
        } else {
          await expectClosedInInput(page, input);
        }
        await expect(chips(select)).toHaveText(["Australia"]);
        await expect.poll(() => countryValue(page)).toBe("au");
      });

      test(`${key} on the first match of typed text picks it`, async ({
        page,
      }) => {
        await openSelectPage(page);
        const select = countrySelect(page);
        const input = textInput(select);

        await input.focus();
        await page.keyboard.type("Ita");
        await expect(menu(page).getByRole("option").first()).toHaveText(
          "Italy",
        );
        await page.keyboard.press(key);
        if (key === "Tab") {
          await expectClosedPastField(page, select, afterCountry(page));
        } else {
          await expectClosedInInput(page, input);
        }
        await expect(chips(select)).toHaveText(["Italy"]);
        await expect.poll(() => countryValue(page)).toBe("it");
      });
    }

    test("Enter on the first match of typed text that is the chosen country closes the menu", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);

      await input.focus();
      await page.keyboard.type("Slove");
      await expect(option(page, "Slovenia")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.keyboard.press("Enter");
      await expectClosedInInput(page, input);
      await expect(chips(select)).toHaveText(["Slovenia"]);
      await expect.poll(() => countryValue(page)).toBe("si");
    });

    test("Enter pressed right after two arrow keys picks the option after the chosen one", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);

      // the option after the chosen one
      await select.locator(".v-field").click();
      const chosen = Number(await option(page, "Slovenia").getAttribute("aria-posinset"));
      const name = ((await menu(page).locator(`[aria-posinset="${chosen + 1}"]`).textContent()) ?? "").trim();
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);

      // the keys come before the menu has finished opening
      await input.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(chips(select)).toHaveText([name]);
      await expect(input).toBeFocused();
      await expect(input).toHaveAttribute("aria-expanded", "false");
    });

    test("text typed while the menu opens on ArrowDown keeps the focus in the input", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);

      await input.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.type("aus");
      await expect(option(page, "Australia")).toBeVisible();
      await page.waitForTimeout(500);
      await expect(input).toBeFocused();
      await expect(input).toHaveValue("aus");
      await page.keyboard.type("t");
      await expect(input).toHaveValue("aust");
      await expect.poll(() => countryValue(page)).toBe("si");
    });

    test("an arrow key pressed while the menu opens moves the focus on from the chosen option", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);

      // the second key comes before the menu has finished opening
      await input.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      const chosen = Number(await option(page, "Slovenia").getAttribute("aria-posinset"));
      const next = menu(page).locator(`[aria-posinset="${chosen + 1}"]`);
      await expect(next).toBeFocused();
      await page.waitForTimeout(500);
      await expect(next).toBeFocused();
      const name = ((await next.textContent()) ?? "").trim();
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select, afterCountry(page));
      await expect(chips(select)).toHaveText([name]);
    });

    test("Tab without a highlighted option closes the menu, keeps the value and leaves the field", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);

      await input.click();
      await expect(menu(page).getByRole("option").first()).toBeVisible();
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select, afterCountry(page));
      await expect(chips(select)).toHaveText(["Slovenia"]);

      await input.click();
      await page.keyboard.type("Xyz");
      await expect(menu(page)).toBeVisible();
      await expect(menu(page).getByRole("option")).toHaveCount(0);
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select, afterCountry(page));
      await expect(chips(select)).toHaveText(["Slovenia"]);

      await clickElsewhere(personDemo(page));
      await expect(chips(select)).toHaveText(["Slovenia"]);
      await expect.poll(() => countryValue(page)).toBe("si");
    });

    test("Shift+Tab closes the menu, keeps the value and moves the focus back", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const active = personDemo(page).getByRole("checkbox", { name: "Active" });

      await textInput(select).focus();
      await page.keyboard.type("Aus");
      await expect(menu(page).getByRole("option")).toHaveText([
        "Austria",
        "Australia",
      ]);
      await page.keyboard.press("Shift+Tab");
      await expectMenuGoneAtOnce(page);
      await expect(active).toBeFocused();
      await page.waitForTimeout(300);
      await expect(active).toBeFocused();
      await expect(chips(select)).toHaveText(["Slovenia"]);

      // from an option focused with the arrows
      await page.keyboard.press("Tab");
      await page.keyboard.type("Aus");
      await page.keyboard.press("ArrowDown");
      await expect(option(page, "Austria")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expectMenuGoneAtOnce(page);
      await expect(active).toBeFocused();
      await page.waitForTimeout(300);
      await expect(active).toBeFocused();
      await expect(chips(select)).toHaveText(["Slovenia"]);
      await expect.poll(() => countryValue(page)).toBe("si");
    });

    test("with the menu closed, Tab and Shift+Tab move the focus without opening the menu", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);
      const clear = select.getByRole("button", { name: "Clear Country" });

      await personDemo(page).getByRole("checkbox", { name: "Active" }).focus();
      await page.keyboard.press("Tab");
      await expect(input).toBeFocused();
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await page.keyboard.press("Tab");
      await expect(clear).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(input).toBeFocused();
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await expect(menuOverlay(page)).toHaveCount(0);
    });

    for (const colorScheme of ["light", "dark"] as const) {
      test(`the highlighted option has a mark of its own, apart from the chosen one (${colorScheme})`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme });
        await openSelectPage(page);
        const select = countrySelect(page);
        const input = textInput(select);
        const outline = (locator: Locator) =>
          locator.evaluate((el) => {
            const style = getComputedStyle(el);
            return `${style.outlineStyle} ${style.outlineColor}`;
          });
        const primary = await select.evaluate((el) => {
          const probe = document.createElement("div");
          probe.style.color = "rgb(var(--v-theme-primary))";
          el.appendChild(probe);
          const color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        });

        // the menu opened with no text typed: nothing is highlighted, the chosen country is marked as chosen
        await input.click();
        const slovenia = option(page, "Slovenia");
        await expect(slovenia).toHaveAttribute("aria-selected", "true");
        await expect(slovenia).toHaveClass(/v-list-item--active/);
        expect(await outline(slovenia)).toMatch(/^none /);
        await expect(input).not.toHaveAttribute("aria-activedescendant");

        // the first match of typed text is highlighted, not chosen
        await page.keyboard.type("Ita");
        const italy = option(page, "Italy");
        await expect(italy).toHaveClass(/df-select-option--highlighted/);
        await expect(italy).not.toHaveClass(/v-list-item--active/);
        await expect(italy).toHaveAttribute("aria-selected", "false");
        expect(await outline(italy)).toBe(`solid ${primary}`);
        await expect(input).toHaveAttribute(
          "aria-activedescendant",
          (await italy.getAttribute("id"))!,
        );

        // an option focused with the arrows takes the mark from the first match
        await page.keyboard.press("Backspace");
        await page.keyboard.press("Backspace");
        await page.keyboard.press("Backspace");
        await page.keyboard.type("Aus");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("ArrowDown");
        const australia = option(page, "Australia");
        await expect(australia).toBeFocused();
        await expect(australia).toHaveClass(/df-select-option--highlighted/);
        await expect(option(page, "Austria")).not.toHaveClass(
          /df-select-option--highlighted/,
        );
        expect(await outline(australia)).toBe(`solid ${primary}`);
        // the option holds the focus, not the input
        await expect(input).not.toHaveAttribute("aria-activedescendant");
      });
    }

    test("aria-activedescendant names the highlighted option only while it is rendered in the menu", async ({
      page,
    }) => {
      await openSelectPage(page);
      const input = textInput(countrySelect(page));

      await input.click();
      await page.keyboard.type("a");
      const first = menu(page).locator(".df-select-option--highlighted");
      await expect(first).toHaveCount(1);
      const id = (await first.getAttribute("id"))!;
      await expect(input).toHaveAttribute("aria-activedescendant", id);

      // the virtual scroll unmounts the options scrolled out of view
      const list = menu(page).locator(".v-list").first();
      await list.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(0);
      await expect(input).not.toHaveAttribute("aria-activedescendant");
      await expect(input).toBeFocused();

      await list.evaluate((el) => {
        el.scrollTop = 0;
      });
      await expect(input).toHaveAttribute("aria-activedescendant", id);
    });

    test("the menu opens with an animation and closes without a warning", async ({
      page,
    }) => {
      await openSelectPage(page);
      const warnings = collectWarnings(page);
      const select = countrySelect(page);
      const input = textInput(select);

      // every enter animation of the menu runs for a minute, until the test finishes it
      await page.evaluate(() => {
        const started: Animation[] = [];
        (window as unknown as { menuAnimations: Animation[] }).menuAnimations =
          started;
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (this: Element, keyframes, options) {
          if (!this.classList.contains("v-autocomplete__content")) {
            return animate.call(this, keyframes, options);
          }
          const animation = animate.call(this, keyframes, {
            ...(options as KeyframeAnimationOptions),
            duration: 60000,
          });
          started.push(animation);
          return animation;
        };
      });
      const started = () =>
        page.evaluate(
          () =>
            (window as unknown as { menuAnimations: Animation[] }).menuAnimations
              .length,
        );

      await input.click();
      await expect.poll(started).toBe(1);
      // a click on the menu while it fades in picks nothing, keeps the menu open and reaches nothing under it
      await page.evaluate(() => {
        const w = window as unknown as { pageClicks: number };
        w.pageClicks = 0;
        document.addEventListener("click", () => w.pageClicks++);
      });
      // the middle of the menu, where an option is; a click on the chosen option would also close the menu
      const box = await menuOverlay(page).boundingBox();
      const x = box!.x + box!.width / 2;
      const y = box!.y + box!.height / 2;
      const chosen = await chips(select).allTextContents();
      await page.mouse.click(x, y);
      await expect(menu(page)).toBeVisible();
      await expect(chips(select)).toHaveText(chosen);
      expect(
        await page.evaluate(() => (window as unknown as { pageClicks: number }).pageClicks),
      ).toBe(0);
      await page.evaluate(() =>
        (window as unknown as { menuAnimations: Animation[] }).menuAnimations.forEach(
          (animation) => animation.finish(),
        ),
      );
      const name = await page.evaluate(
        ([px, py]) =>
          document.elementFromPoint(px, py)?.closest('[role="option"]')?.textContent?.trim(),
        [x, y],
      );
      expect(name).toBeTruthy();
      await page.mouse.click(x, y);
      await expect(menu(page)).toHaveCount(0);
      await expect(chips(select)).toHaveText([name!]);

      await input.click();
      await expect(menu(page).getByRole("option").first()).toBeVisible();
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select, afterCountry(page));

      await input.focus();
      await page.keyboard.type("Ita");
      await page.keyboard.press("Enter");
      await expectClosedInInput(page, input);

      await input.click();
      await expect(menu(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(input).toHaveAttribute("aria-expanded", "false");

      await input.click();
      await expect(menu(page)).toBeVisible();
      await clickElsewhere(personDemo(page));
      await expectLeft(select);
      await page.waitForTimeout(500);
      expect(warnings).toEqual([]);
    });

    test("Enter or Tab on the chosen first match clears the typed text", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);

      for (const key of ["Enter", "Tab"]) {
        await input.focus();
        await page.keyboard.type("Slove");
        await expect(option(page, "Slovenia")).toHaveAttribute(
          "aria-selected",
          "true",
        );
        await page.keyboard.press(key);
        if (key === "Tab") {
          await expectClosedPastField(page, select, afterCountry(page));
        } else {
          await expectClosedInInput(page, input);
        }
        await expect(input).toHaveValue("");
        await expect(chips(select)).toHaveText(["Slovenia"]);
      }
      await expect.poll(() => countryValue(page)).toBe("si");
    });

    test("a click on the clear button while the menu is open clears the value and keeps the focus in the input", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = countrySelect(page);
      const input = textInput(select);

      await input.click();
      await expect(menu(page).getByRole("option").first()).toBeVisible();
      await select.getByRole("button", { name: "Clear Country" }).click();
      await expect(chips(select)).toHaveCount(0);
      await expect.poll(() => countryValue(page)).toBeNull();
      await page.waitForTimeout(300);
      await expect(input).toBeFocused();
    });
  });

  test.describe("multiple select", () => {
    test("Enter toggles the highlighted option, keeps the others and the menu open", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);
      const input = textInput(select);

      // the first match of typed text
      await input.focus();
      await page.keyboard.type("app");
      await page.keyboard.press("Enter");
      await expect(chips(select)).toHaveText(["Apple", "Cherry"]);
      await expect(menu(page)).toBeVisible();
      await page.keyboard.type("che");
      await expect(option(page, "Cherry")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.keyboard.press("Enter");
      await expect(chips(select)).toHaveText(["Apple"]);
      await expect(menu(page)).toBeVisible();
      await expect(input).toBeFocused();

      // an option focused with the arrows; it keeps the focus
      await page.keyboard.type("dur");
      await page.keyboard.press("ArrowDown");
      await expect(option(page, "Durian")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(chips(select)).toHaveText(["Apple", "Durian"]);
      await expect(option(page, "Durian")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(chips(select)).toHaveText(["Apple"]);
      await expect(option(page, "Durian")).toBeFocused();
      await expect(menu(page)).toBeVisible();

      await page.keyboard.press("Escape");
      await clickElsewhere(basicDemo(page));
      await expect(chips(select)).toHaveText(["Apple"]);
      await expect(fruitValue(page)).toContainText("apple");
      await expect(fruitValue(page)).not.toContainText("cherry");
    });

    test("Tab adds the highlighted option, never removes it, and closes the menu", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);
      const input = textInput(select);

      await input.focus();
      await page.keyboard.type("ban");
      await expect(menu(page).getByRole("option")).toHaveText(["Banana"]);
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(chips(select)).toHaveText(["Banana", "Cherry"]);

      await input.focus();
      await page.keyboard.type("che");
      await expect(option(page, "Cherry")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(chips(select)).toHaveText(["Banana", "Cherry"]);

      // an option that is not chosen, focused with the arrows
      await input.focus();
      // the menu opens on the first chosen option
      await page.keyboard.press("ArrowDown");
      await expect(option(page, "Banana")).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(option(page, "Cherry")).toBeFocused();
      await page.keyboard.press("ArrowDown");
      const durian = option(page, "Durian");
      await expect(durian).toBeFocused();
      await expect(durian).toHaveAttribute("aria-selected", "false");
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(chips(select)).toHaveText(["Banana", "Cherry", "Durian"]);
      await expect(fruitValue(page)).toContainText("durian");
    });

    test("an arrow key pressed while the menu opens moves the focus on from the chosen option, and Tab adds it", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);
      const input = textInput(select);

      // the second key comes before the menu has finished opening
      await input.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      const durian = option(page, "Durian");
      await expect(durian).toBeFocused();
      await page.waitForTimeout(500);
      await expect(durian).toBeFocused();
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(chips(select)).toHaveText(["Cherry", "Durian"]);
      await expect(fruitValue(page)).toContainText("durian");
    });

    test("Enter or Tab on the chosen first match clears the typed text", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);
      const input = textInput(select);

      await input.focus();
      await page.keyboard.type("che");
      await expect(option(page, "Cherry")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(input).toHaveValue("");
      await expect(chips(select)).toHaveText(["Cherry"]);

      await input.focus();
      await page.keyboard.type("ban");
      await page.keyboard.press("Enter");
      await page.keyboard.type("ban");
      await expect(option(page, "Banana")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.keyboard.press("Enter");
      await expect(input).toHaveValue("");
      await expect(chips(select)).toHaveText(["Cherry"]);
    });

    test("Tab without a highlighted option closes the menu and leaves the field", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);

      await select.locator(".v-field").click();
      await expect(menu(page).getByRole("option").first()).toBeVisible();
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(chips(select)).toHaveText(["Cherry"]);
      await expect(fruitValue(page)).toContainText("cherry");
    });

    test("Shift+Tab closes the menu and leaves the focus on the chip's close button it reaches", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);
      const remove = select.getByRole("button", { name: "Remove Cherry" });

      await select.locator(".v-field").click();
      await expect(menu(page).getByRole("option").first()).toBeVisible();
      await page.keyboard.press("Shift+Tab");
      await expectMenuGoneAtOnce(page);
      await expect(remove).toBeFocused();
      await page.waitForTimeout(300);
      await expect(remove).toBeFocused();
      await expect(chips(select)).toHaveText(["Cherry"]);
    });

    test("Shift+Tab without chips closes the menu and leaves the focus on the previous field", async ({ page }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);
      const input = textInput(select);

      await select.getByRole("button", { name: "Remove Cherry" }).click();
      await expect(chips(select)).toHaveCount(0);
      await page.keyboard.press("Escape");
      // the element Shift+Tab reaches from the input while the menu is closed
      await input.focus();
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await page.keyboard.press("Shift+Tab");
      await expectLeft(select);
      const previous = page.locator(":focus");
      await previous.evaluate((el) => el.setAttribute("data-e2e-previous", ""));

      await select.locator(".v-field").click();
      await expect(menu(page).getByRole("option").first()).toBeVisible();
      await page.keyboard.press("Shift+Tab");
      await expectMenuGoneAtOnce(page);
      await expect(page.locator("[data-e2e-previous]")).toBeFocused();
      await page.waitForTimeout(300);
      await expect(page.locator("[data-e2e-previous]")).toBeFocused();
      await expectLeft(select);
    });

    test("a click on a chip's close button while the menu is open removes the chip and keeps the focus in the input", async ({
      page,
    }) => {
      await openSelectPage(page);
      const select = fruitSelect(page);
      const input = textInput(select);

      await select.locator(".v-field").click();
      await menuEntered(page);
      await option(page, "Apple").click();
      await expect(chips(select)).toHaveText(["Apple", "Cherry"]);
      await select.getByRole("button", { name: "Remove Cherry" }).click();
      await expect(chips(select)).toHaveText(["Apple"]);
      await page.waitForTimeout(300);
      await expect(input).toBeFocused();
      await expect(fruitValue(page)).not.toContainText("cherry");
    });
  });

  /**
   * Keys pressed before the menu has entered act on the option the user's arrow keys reach once the menu shows. The
   * menu is held in each phase of its opening: hidden (the animation frames the page requests are held) and fading in
   * (its enter animation is paused).
   */
  test.describe("keys before the menu has entered", () => {
    const PHASES = ["hidden", "fading in"] as const;
    type Phase = (typeof PHASES)[number];

    // Holds a menu that opens from now on in `phase`. opened() waits until the menu is in that phase; entered() lets it
    // enter.
    async function holdOpening(page: Page, phase: Phase) {
      await page.evaluate((held) => {
        const w = window as any;
        const requestFrame = window.requestAnimationFrame.bind(window);
        const animate = Element.prototype.animate;
        const frames: FrameRequestCallback[] = [];
        const animations: Animation[] = [];
        if (held === "hidden") {
          window.requestAnimationFrame = (callback) => {
            frames.push(callback);
            return 0;
          };
        } else {
          Element.prototype.animate = function (...args: Parameters<Element["animate"]>) {
            const animation = animate.apply(this, args);
            animation.pause();
            animations.push(animation);
            return animation;
          };
        }
        w.releaseOpening = () => {
          window.requestAnimationFrame = requestFrame;
          Element.prototype.animate = animate;
          frames.splice(0).forEach((callback) => requestFrame(callback));
          animations.splice(0).forEach((animation) => animation.play());
        };
      }, phase);
      return {
        opened: async () => {
          if (phase === "hidden") return;
          await page.waitForFunction(() =>
            Array.from(
              document.querySelectorAll<HTMLElement>(".v-overlay-container .v-autocomplete__content"),
            ).some((el) => el.style.visibility !== "hidden" && el.getAnimations().length > 0),
          );
        },
        entered: async () => {
          await page.evaluate(() => (window as any).releaseOpening());
          await menuEntered(page);
        },
      };
    }

    // the name of the option `offset` places after the chosen country in the menu
    async function countryNear(page: Page, offset: number): Promise<string> {
      const select = countrySelect(page);
      await select.locator(".v-field").click();
      const chosen = Number(await option(page, "Slovenia").getAttribute("aria-posinset"));
      const near = menu(page).locator(`[aria-posinset="${chosen + offset}"]`);
      const name = ((await near.textContent()) ?? "").trim();
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);
      return name;
    }

    for (const phase of PHASES) {
      test.describe(`while the menu is ${phase}`, () => {
        test("single select: Enter after two arrow keys picks the option after the chosen one", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = countrySelect(page);
          const input = textInput(select);
          const name = await countryNear(page, 1);

          const opening = await holdOpening(page, phase);
          await input.focus();
          await page.keyboard.press("ArrowDown");
          await opening.opened();
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Enter");
          await expect(chips(select)).toHaveText([name]);
          await opening.entered();
          await expectClosedInInput(page, input);
          await expect(chips(select)).toHaveText([name]);
        });

        test("single select: Tab after two ArrowUp keys picks the option before the chosen one and leaves the field", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = countrySelect(page);
          const input = textInput(select);
          const name = await countryNear(page, -1);

          const opening = await holdOpening(page, phase);
          await input.focus();
          await page.keyboard.press("ArrowUp");
          await opening.opened();
          await page.keyboard.press("ArrowUp");
          await page.keyboard.press("Tab");
          await expect(chips(select)).toHaveText([name]);
          await opening.entered();
          await expectClosedPastField(
            page,
            select,
            personDemo(page).getByRole("button", { name: /First Name/ }),
          );
          await expect(chips(select)).toHaveText([name]);
        });

        test("single select: Enter right after the opening arrow key keeps the chosen option", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = countrySelect(page);
          const input = textInput(select);

          const opening = await holdOpening(page, phase);
          await input.focus();
          await page.keyboard.press("ArrowDown");
          await opening.opened();
          await page.keyboard.press("Enter");
          await expect(input).toHaveAttribute("aria-expanded", "false");
          await opening.entered();
          await expectClosedInInput(page, input);
          await expect(chips(select)).toHaveText(["Slovenia"]);
          await expect.poll(() => countryValue(page)).toBe("si");
        });

        test("multiple select: Tab after two arrow keys adds the option after the chosen one", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);
          const input = textInput(select);

          const opening = await holdOpening(page, phase);
          await input.focus();
          await page.keyboard.press("ArrowDown");
          await opening.opened();
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Tab");
          await expect(chips(select)).toHaveText(["Cherry", "Durian"]);
          await opening.entered();
          await expectClosedPastField(page, select);
          await expect(chips(select)).toHaveText(["Cherry", "Durian"]);
        });

        test("multiple select: Enter after two arrow keys adds the option after the chosen one, which keeps the focus", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);
          const input = textInput(select);

          const opening = await holdOpening(page, phase);
          await input.focus();
          await page.keyboard.press("ArrowDown");
          await opening.opened();
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Enter");
          await expect(chips(select)).toHaveText(["Cherry", "Durian"]);
          await opening.entered();
          await expect(option(page, "Durian")).toBeFocused();
          await page.keyboard.press("ArrowDown");
          await expect(option(page, "Durian")).not.toBeFocused();
          await page.keyboard.press("Escape");
          await expect(chips(select)).toHaveText(["Cherry", "Durian"]);
        });

        test("multiple select without a choice: Tab after two arrow keys adds the second option", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);
          const input = textInput(select);
          await select.locator(".v-field").hover();
          await select.getByRole("button", { name: "Clear Choose your fruit" }).click();
          await expect(chips(select)).toHaveCount(0);
          await clickElsewhere(basicDemo(page));

          const opening = await holdOpening(page, phase);
          await input.focus();
          await page.keyboard.press("ArrowDown");
          await opening.opened();
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Tab");
          await expect(chips(select)).toHaveText(["Banana"]);
          await opening.entered();
          await expectClosedPastField(page, select);
          await expect(chips(select)).toHaveText(["Banana"]);
        });

        // A click opens the menu without focusing an option; ArrowDown then focuses the option after the chosen one
        // (ArrowUp: before it), else the first (ArrowUp: the last) one. Locator clicks wait for animation frames,
        // which the hidden phase holds: the mouse clicks at the field's position.
        async function clickOpen(page: Page, select: Locator, phase: Phase) {
          const box = await select.locator(".v-field").boundingBox();
          if (!box) throw new Error("the field is not shown");
          const opening = await holdOpening(page, phase);
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          await expect(textInput(select)).toHaveAttribute("aria-expanded", "true");
          await opening.opened();
          return opening;
        }

        test("click-opened single select: ArrowDown focuses the option after the chosen one", async ({ page }) => {
          await openSelectPage(page);
          const select = countrySelect(page);
          const name = await countryNear(page, 1);

          const opening = await clickOpen(page, select, phase);
          await page.keyboard.press("ArrowDown");
          await opening.entered();
          await expect(option(page, name)).toBeFocused();
          await page.keyboard.press("Enter");
          await expect(chips(select)).toHaveText([name]);
        });

        test("click-opened single select: Enter after two ArrowDown keys picks the second option after the chosen one", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = countrySelect(page);
          const name = await countryNear(page, 2);

          const opening = await clickOpen(page, select, phase);
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Enter");
          await expect(chips(select)).toHaveText([name]);
          await opening.entered();
          await expectClosedInInput(page, textInput(select));
          await expect(chips(select)).toHaveText([name]);
        });

        test("click-opened single select: Tab after ArrowUp picks the option before the chosen one and leaves the field", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = countrySelect(page);
          const name = await countryNear(page, -1);

          const opening = await clickOpen(page, select, phase);
          await page.keyboard.press("ArrowUp");
          await page.keyboard.press("Tab");
          await expect(chips(select)).toHaveText([name]);
          await opening.entered();
          await expectClosedPastField(
            page,
            select,
            personDemo(page).getByRole("button", { name: /First Name/ }),
          );
          await expect(chips(select)).toHaveText([name]);
        });

        test("click-opened multiple select: Tab after two ArrowDown keys adds the second option after the chosen one", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);

          const opening = await clickOpen(page, select, phase);
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Tab");
          await expect(chips(select)).toHaveText(["Cherry", "Elderflower"]);
          await opening.entered();
          await expectClosedPastField(page, select);
          await expect(chips(select)).toHaveText(["Cherry", "Elderflower"]);
        });

        test("click-opened multiple select: Enter after ArrowDown adds the option after the chosen one, which keeps the focus", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);

          const opening = await clickOpen(page, select, phase);
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Enter");
          await expect(chips(select)).toHaveText(["Cherry", "Durian"]);
          await opening.entered();
          await expect(option(page, "Durian")).toBeFocused();
          await page.keyboard.press("ArrowDown");
          await expect(option(page, "Elderflower")).toBeFocused();
          await page.keyboard.press("Escape");
          await expect(chips(select)).toHaveText(["Cherry", "Durian"]);
        });

        test("menu opened by typed text: ArrowDown focuses the first matching option", async ({ page }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);
          const input = textInput(select);
          await input.focus();

          const opening = await holdOpening(page, phase);
          await page.keyboard.type("e");
          await expect(input).toHaveAttribute("aria-expanded", "true");
          await opening.opened();
          await page.keyboard.press("ArrowDown");
          await opening.entered();
          await expect(menu(page).getByRole("option")).toHaveText(["Apple", "Cherry", "Elderflower"]);
          await expect(option(page, "Apple")).toBeFocused();
        });

        test("click-opened multiple select without a choice: ArrowUp focuses the last option", async ({ page }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);
          await select.locator(".v-field").hover();
          await select.getByRole("button", { name: "Clear Choose your fruit" }).click();
          await expect(chips(select)).toHaveCount(0);
          await clickElsewhere(basicDemo(page));

          const opening = await clickOpen(page, select, phase);
          await page.keyboard.press("ArrowUp");
          await opening.entered();
          await expect(option(page, "Elderflower")).toBeFocused();
          await page.keyboard.press("ArrowUp");
          await expect(option(page, "Durian")).toBeFocused();
        });

        test("click-opened multiple select: End after ArrowDown focuses the last option, ArrowLeft and Delete keep it", async ({
          page,
        }) => {
          await openSelectPage(page);
          const select = fruitSelect(page);

          const opening = await clickOpen(page, select, phase);
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("End");
          await page.keyboard.press("ArrowLeft");
          await page.keyboard.press("Delete");
          await opening.entered();
          await expect(option(page, "Elderflower")).toBeFocused();
          await expect(chips(select)).toHaveText(["Cherry"]);
          await page.keyboard.press("Enter");
          await expect(chips(select)).toHaveText(["Cherry", "Elderflower"]);
        });
      });
    }

    // The country menu's virtual scroll mounts its last options only once Vuetify scrolls to them: Vuetify focuses the
    // last option a frame after the key, and each held key goes on from the option the one before has focused.
    test.describe("held keys on a long menu without a choice", () => {
      async function clearCountry(page: Page): Promise<Locator> {
        const select = countrySelect(page);
        await select.locator(".v-field").hover();
        await select.getByRole("button", { name: /^Clear/ }).click();
        await expect(chips(select)).toHaveCount(0);
        await clickElsewhere(personDemo(page));
        await expect(menu(page)).toHaveCount(0);
        await select.scrollIntoViewIfNeeded();
        return select;
      }

      // the name of the option `offset` places before the end of the country menu
      async function countryFromEnd(page: Page, select: Locator, offset: number): Promise<string> {
        await select.locator(".v-field").click();
        await menuEntered(page);
        const size = Number(await menu(page).getByRole("option").first().getAttribute("aria-setsize"));
        await page.keyboard.press("ArrowUp");
        await expect(menu(page).locator(`[aria-posinset="${size}"]`)).toBeFocused();
        const name = await menu(page).locator(`[aria-posinset="${size - offset}"]`).textContent();
        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);
        return (name ?? "").trim();
      }

      test("click-opened: two ArrowUp keys focus the option before the last one", async ({ page }) => {
        await openSelectPage(page);
        const select = await clearCountry(page);
        const name = await countryFromEnd(page, select, 1);
        await clickElsewhere(personDemo(page));

        const box = await select.locator(".v-field").boundingBox();
        if (!box) throw new Error("the field is not shown");
        const opening = await holdOpening(page, "hidden");
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(textInput(select)).toHaveAttribute("aria-expanded", "true");
        await page.keyboard.press("ArrowUp");
        await page.keyboard.press("ArrowUp");
        await opening.entered();
        await expect(option(page, name)).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(chips(select)).toHaveText([name]);
      });

      test("arrow-opened: a further ArrowUp moves on from the last option", async ({ page }) => {
        await openSelectPage(page);
        const select = await clearCountry(page);
        const name = await countryFromEnd(page, select, 1);
        const input = textInput(select);
        await clickElsewhere(personDemo(page));

        const opening = await holdOpening(page, "hidden");
        await input.focus();
        await page.keyboard.press("ArrowUp");
        await page.keyboard.press("ArrowUp");
        await opening.entered();
        await expect(option(page, name)).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(chips(select)).toHaveText([name]);
      });
    });
  });

  test.describe("select with fetchChoices", () => {
    test.setTimeout(60000);

    test("Tab on the first fetched match picks it; Tab without a highlighted option keeps the value", async ({
      page,
    }) => {
      await openLanguages(page);
      const select = languageSelect(page);
      const input = textInput(select);

      await input.click();
      await page.keyboard.type("Py");
      await expect(option(page, /Python\W+Dynamically typed/)).toBeVisible(
        FETCH,
      );
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(languageValue(page)).toHaveText(/Selected value:\s*py\s*$/);

      await input.focus();
      await page.keyboard.press("ArrowDown");
      await expect(menu(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await input.click();
      await expect(menu(page)).toBeVisible();
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(languageValue(page)).toHaveText(/Selected value:\s*py\s*$/);
    });

    test("Tab or Escape while a fetch is in flight closes the menu, which stays closed once the choices arrive", async ({
      page,
    }) => {
      await openLanguages(page);
      await minimumQueryCheckbox(page).check();
      const select = languageSelect(page);
      const input = textInput(select);

      await input.click();
      await page.keyboard.type("Py");
      await expect(menu(page)).toContainText("Loading");
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await page.waitForTimeout(4000);
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await expect(menuOverlay(page)).toHaveCount(0);
      await expect(languageValue(page)).toHaveText(NO_LANGUAGE);

      await input.click();
      await page.keyboard.type("Ja");
      await expect(menu(page)).toContainText("Loading");
      await page.keyboard.press("Escape");
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await page.waitForTimeout(4000);
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await expect(menuOverlay(page)).toHaveCount(0);
      await expect(input).toBeFocused();
      await expect(languageValue(page)).toHaveText(NO_LANGUAGE);

      // typing opens it again
      await page.keyboard.type("v");
      await expect(option(page, /\bJava\W+Statically typed/)).toBeVisible(
        FETCH,
      );
    });

    test("Enter while a fetch is in flight picks nothing, also once the choices arrive", async ({
      page,
    }) => {
      await openLanguages(page);
      await minimumQueryCheckbox(page).check();
      const select = languageSelect(page);
      const input = textInput(select);

      await input.click();
      await page.keyboard.type("Ja");
      await expect(menu(page)).toContainText("Loading");
      await page.keyboard.press("Enter");
      await expect(option(page, /\bJava\W+Statically typed/)).toBeVisible(
        FETCH,
      );
      await expect(menu(page)).toBeVisible();
      await expect(languageValue(page)).toHaveText(NO_LANGUAGE);
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(languageValue(page)).toHaveText(/Selected value:\s*js\s*$/);
    });

    test("a multiple taggable select: Tab adds the highlighted choice, Enter toggles it", async ({
      page,
    }) => {
      await openLanguages(page);
      await ajaxCheckbox(page, "Multiple choice").check();
      await ajaxCheckbox(page, "Allow new value entry").check();
      const select = await rendered(languageSelect(page));
      const input = textInput(select);

      await input.click();
      await page.keyboard.type("Rub");
      await expect(option(page, /Ruby\W+Dynamically typed/)).toBeVisible(FETCH);
      await page.keyboard.press("Tab");
      await expectClosedPastField(page, select);
      await expect(languageValue(page)).toHaveText(/\[\s*"ruby"\s*\]/);

      await input.click();
      await page.keyboard.type("Rub");
      const ruby = option(page, /Ruby\W+Dynamically typed/);
      await expect(ruby).toHaveAttribute("aria-selected", "true", FETCH);
      await page.keyboard.press("Enter");
      await expect(languageValue(page)).toHaveText(/\[\s*\]/);
      await expect(input).toBeFocused();
    });
  });
});

// The field keeps its focus state when the focus moves between its clear button and its input: typing then filters
// the choices in an opened menu.
for (const [name, enterInput] of [
  ["Shift+Tab", async (page: Page) => page.keyboard.press("Shift+Tab")],
  ["a script", async (page: Page) => textInput(fruitSelect(page)).focus()],
] as const) {
  test(`back on the input from the clear button by ${name}, typing opens the menu filtered`, async ({ page }) => {
    await openSelectPage(page);
    const select = fruitSelect(page);
    const input = textInput(select);
    const clear = select.getByRole("button", { name: "Clear Choose your fruit" });

    await input.focus();
    await page.keyboard.press("Escape");
    await expect(clear).not.toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
    await page.keyboard.press("Tab");
    await expectLeft(select);
    await page.keyboard.press("Shift+Tab");
    await expect(clear).toBeFocused();
    await enterInput(page);
    await expect(input).toBeFocused();
    await expect(select.locator(".v-field")).toHaveClass(/v-field--focused/);

    await page.keyboard.type("el");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await expect(menu(page).getByRole("option")).toHaveText(["Elderflower"]);
  });
}
