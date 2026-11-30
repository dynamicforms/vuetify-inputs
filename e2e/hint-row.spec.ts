import { expect, test } from './test';

import { chooseDensityVariant, openDensityDemo } from './helpers';

// bottom of each field's outermost control on the row whose columns stretch their fields, one of which has a hint
function controlBottoms(page: import('@playwright/test').Page) {
  return page
    .locator('.hint-row')
    .evaluate((row) => [...row.querySelectorAll(':scope > .v-col')].map((col) =>
      col.querySelector('.v-field')!.getBoundingClientRect().bottom,
    ),
  );
}

for (const variant of ['outlined', 'underlined', 'plain']) {
  test(`a hint on one field leaves the controls of the row level, ${variant}`, async ({ page }) => {
    await openDensityDemo(page, { width: 1400, height: 1000 });
    await chooseDensityVariant(page, variant);
    await expect(page.locator('.hint-row .v-field').first()).toHaveClass(new RegExp(`v-field--variant-${variant}`));
    await expect(page.locator('.hint-row .v-messages', { hasText: 'A hint long enough' })).toBeVisible();

    const bottoms = await controlBottoms(page);
    expect(bottoms).toHaveLength(4);
    // level: within a pixel, as the fields' fractional positions round differently
    expect(Math.max(...bottoms) - Math.min(...bottoms), `control bottoms ${bottoms.join(', ')}`).toBeLessThan(1);
  });
}
