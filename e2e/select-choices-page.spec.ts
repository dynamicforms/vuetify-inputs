import { expect, type Page, test } from './test';

// Selects on /e2e/select-choices-page whose fetchChoices answers the first 5 of the stops matching the search text with
// their total: the menu ends with a notice that is never picked. Every scenario runs with every timing of the answer.

const TIMINGS = ['immediate', 'macrotask', 'delayed', 'rejected'] as const;
type Timing = (typeof TIMINGS)[number];
const answers = (timing: Timing) => timing !== 'rejected';
const DELAYED_MS = 1500;

const NOTICE = 'Showing 5 of 12 matches, refine the search.';
const CAPPED_NOTICE = 'Showing 5 of more than 10 matches, refine the search.';
const FIRST_PAGE = ['Stop 1', 'Stop 2', 'Stop 3', 'Stop 4', 'Stop 5'];

const field = (page: Page, label: string) =>
  page.locator('.select-choices-page .v-input', { has: page.getByText(label, { exact: true }) });
const textInput = (page: Page, label: string) => field(page, label).locator('input:not([type="hidden"])');
const menu = (page: Page) => page.locator('.v-overlay-container .v-overlay--active');
const notice = (page: Page) => menu(page).locator('.df-select-choices-notice');
const options = (page: Page) => menu(page).locator('.v-list-item[role="option"]');
const value = (page: Page, cls: string) => page.locator(`.${cls}`);

async function openPage(page: Page, timing: Timing) {
  await page.goto(`/e2e/select-choices-page?timing=${timing}`);
  await expect(page.locator('.choices-page-timing')).toHaveText(timing);
  await expect(field(page, 'Stops')).toBeVisible();
}

// opens the menu with a click and waits until the answer for it has arrived
async function openMenu(page: Page, label: string, timing: Timing) {
  await textInput(page, label).click();
  await waitForAnswer(page, timing);
}

async function waitForAnswer(page: Page, timing: Timing) {
  if (answers(timing)) await expect(options(page)).toHaveCount(5, { timeout: DELAYED_MS + 3000 });
  else await page.waitForTimeout(500);
}

for (const timing of TIMINGS) {
  test.describe(`server answering ${timing}`, () => {
    test.beforeEach(({ page }) => openPage(page, timing));

    test('the menu ends with the notice of the shown and the total matches, a disabled option', async ({ page }) => {
      await openMenu(page, 'Stop', timing);
      if (!answers(timing)) {
        await expect(notice(page)).toHaveCount(0);
        return;
      }
      await expect(options(page)).toHaveText(FIRST_PAGE);
      await expect(notice(page)).toHaveText(NOTICE);
      await expect(notice(page)).toHaveAttribute('role', 'option');
      await expect(notice(page)).toHaveAttribute('aria-disabled', 'true');
      const last = await menu(page)
        .locator('.v-list')
        .evaluate((list) => list.lastElementChild?.classList.contains('df-select-choices-notice'));
      expect(last).toBe(true);
    });

    test('a total counted up to its cap says "more than"', async ({ page }) => {
      await openMenu(page, 'Stop, counted up to 10', timing);
      if (answers(timing)) await expect(notice(page)).toHaveText(CAPPED_NOTICE);
      else await expect(notice(page)).toHaveCount(0);
    });

    test('a click on the notice picks nothing and keeps the menu open', async ({ page }) => {
      await openMenu(page, 'Stops', timing);
      if (!answers(timing)) {
        await expect(notice(page)).toHaveCount(0);
        return;
      }
      // Playwright's actionability check refuses an aria-disabled element; the user's click is not refused
      await expect(notice(page)).toBeVisible();
      await notice(page).click({ force: true });

      await expect(notice(page)).toBeVisible();
      await expect(value(page, 'stops-value')).toHaveText('Stops value: []');
      await expect(textInput(page, 'Stops')).toBeFocused();
    });

    test('arrow keys pass the notice, and Enter on the last option picks it', async ({ page }) => {
      await openMenu(page, 'Stop', timing);
      if (!answers(timing)) {
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(value(page, 'stop-value')).toHaveText('Stop value: null');
        return;
      }
      await page.keyboard.press('ArrowDown');
      await expect(options(page).nth(0)).toBeFocused();
      for (let i = 1; i < 5; i += 1) await page.keyboard.press('ArrowDown');
      await expect(options(page).nth(4)).toBeFocused();
      // past the last option the focus wraps to the first one
      await page.keyboard.press('ArrowDown');
      await expect(options(page).nth(0)).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(options(page).nth(4)).toBeFocused();
      await page.keyboard.press('End');
      await expect(options(page).nth(4)).toBeFocused();

      await page.keyboard.press('Enter');
      await expect(value(page, 'stop-value')).toHaveText('Stop value: 5');
    });

    for (const key of ['Enter', 'Tab']) {
      test(`${key} after typed text picks the first match, never the notice`, async ({ page }) => {
        await textInput(page, 'Stop').click();
        await page.keyboard.type('stop');
        await waitForAnswer(page, timing);
        if (answers(timing)) {
          await expect(notice(page)).toHaveText(NOTICE);
          // the autocomplete highlights the first match
          await expect(options(page).nth(0)).toHaveClass(/df-select-option--highlighted/);
          await expect(notice(page)).not.toHaveClass(/df-select-option--highlighted/);
        }
        await page.keyboard.press(key);

        await expect(value(page, 'stop-value')).toHaveText(answers(timing) ? 'Stop value: 1' : 'Stop value: null');
      });
    }

    test('a multiple select toggles options with Enter, and Tab adds the last one, never the notice', async ({
      page,
    }) => {
      await openMenu(page, 'Stops', timing);
      if (!answers(timing)) {
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Tab');
        await expect(value(page, 'stops-value')).toHaveText('Stops value: []');
        return;
      }
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(value(page, 'stops-value')).toHaveText('Stops value: [ 1 ]');
      await page.keyboard.press('End');
      await expect(options(page).nth(4)).toBeFocused();
      await page.keyboard.press('Tab');

      await expect(value(page, 'stops-value')).toHaveText('Stops value: [ 1, 5 ]');
    });

    test('a taggable select shows the notice and Enter picks the first match', async ({ page }) => {
      await textInput(page, 'Stop or new name').click();
      await page.keyboard.type('stop');
      await waitForAnswer(page, timing);
      if (answers(timing)) await expect(notice(page)).toHaveText(NOTICE);
      else await expect(notice(page)).toHaveCount(0);
      await page.keyboard.press('Enter');

      await expect(value(page, 'tag-value')).toHaveText(answers(timing) ? 'Tag value: 1' : 'Tag value: stop');
    });

    test('the notice goes once an answer holds all the matches', async ({ page }) => {
      await textInput(page, 'Stops').click();
      await page.keyboard.type('stop');
      await waitForAnswer(page, timing);
      if (answers(timing)) await expect(notice(page)).toHaveText(NOTICE);
      await page.keyboard.type(' 1');
      // "Stop 1", "Stop 10", "Stop 11" and "Stop 12": four matches, all on the page
      if (answers(timing)) await expect(options(page)).toHaveCount(4, { timeout: DELAYED_MS + 3000 });
      else await page.waitForTimeout(500);
      await expect(notice(page)).toHaveCount(0);
    });

    test('while a changed search text waits for its answer, the menu filters the page and shows no notice', async ({
      page,
    }) => {
      await textInput(page, 'Stop').click();
      await page.keyboard.type('stop');
      await waitForAnswer(page, timing);
      if (answers(timing)) await expect(notice(page)).toHaveText(NOTICE);
      await page.keyboard.type(' 2');
      if (timing === 'delayed') {
        await expect(options(page)).toHaveText(['Stop 2']);
        await expect(notice(page)).toHaveCount(0);
      }
      if (answers(timing)) {
        await expect(options(page)).toHaveText(['Stop 2'], { timeout: DELAYED_MS + 3000 });
      } else await page.waitForTimeout(500);
      await expect(notice(page)).toHaveCount(0);
    });

    test('the menu shows the matches the server answers, words in any order', async ({ page }) => {
      await textInput(page, 'Stop').click();
      await page.keyboard.type('1 stop');
      if (!answers(timing)) {
        await page.waitForTimeout(500);
        await expect(notice(page)).toHaveCount(0);
        return;
      }
      await expect(options(page)).toHaveText(['Stop 1', 'Stop 10', 'Stop 11', 'Stop 12'], {
        timeout: DELAYED_MS + 3000,
      });
      await page.keyboard.press('Enter');
      await expect(value(page, 'stop-value')).toHaveText('Stop value: 1');
    });

    test('a refused call keeps the notice for the search text of the page and hides it for another', async ({
      page,
    }) => {
      // the setup call is the one call answered
      await openMenu(page, 'Stop, refused after the first answer', timing);
      if (!answers(timing)) {
        await expect(notice(page)).toHaveCount(0);
        return;
      }
      await expect(options(page)).toHaveText(FIRST_PAGE);
      await expect(notice(page)).toHaveText(NOTICE);

      await page.keyboard.type('stop 3');
      await expect(options(page)).toHaveText(['Stop 3']);
      await expect(notice(page)).toHaveCount(0);
      await page.keyboard.press('Escape');
    });
  });
}
