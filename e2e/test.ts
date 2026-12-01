import { type Page, test as base } from "@playwright/test";

export * from "@playwright/test";

// the icon SVG every icon provider of vue-cached-icon answers with: icons load at once and need no network
const ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>';
const ICON_URLS =
  /^https:\/\/cdn\.jsdelivr\.net\/npm\/(@mdi\/svg|ionicons|@fortawesome\/fontawesome-free)@[^/]+\/.*\.svg$/;

/**
 * Playwright's `test`, with the icon requests of every page answered locally and the file dialogs of the page
 * intercepted for the whole test.
 */
export const test = base.extend<{ stubIcons: void; interceptFileChoosers: void }>({
  stubIcons: [
    async ({ context }, use) => {
      await context.route(ICON_URLS, (route) =>
        route.fulfill({
          contentType: "image/svg+xml",
          headers: { "access-control-allow-origin": "*" },
          body: ICON_SVG,
        }),
      );
      await use();
    },
    { auto: true },
  ],
  // Playwright intercepts file dialogs only while the page has a filechooser listener. In Firefox a dialog opened just
  // after the interception is switched on again can get the native picker, which a headless browser never closes;
  // the input then opens no further dialog. A listener for the whole test keeps the interception on.
  interceptFileChoosers: [
    async ({ page }, use) => {
      page.on("filechooser", () => {});
      await use();
    },
    { auto: true },
  ],
});

/**
 * Waits until every menu in the overlay container has entered: a select's menu takes no click while it fades in.
 */
export async function menuEntered(page: Page) {
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".v-overlay-container .v-overlay__content")).every(
      (el) => el.style.visibility !== "hidden" && el.getAnimations().length === 0,
    ),
  );
}
