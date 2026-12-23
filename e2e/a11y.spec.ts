import AxeBuilder from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';
import { open, test } from './helpers';

const audit = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
};

for (const colorScheme of ['light', 'dark'] as const) {
  test(`no accessibility violations axe can find, ${colorScheme}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await open(page, '#/week/2027-01-06');
    // Collect everything first, so one failure doesn't hide the next.
    const found: string[] = [];
    for (const view of ['w', 'm', 'a', 'd']) {
      await page.keyboard.press(view);
      found.push(...(await audit(page)).map((v) => `view ${view}: ${v}`));
    }
    for (const dialog of ['c', '?', '/']) {
      await page.keyboard.press(dialog);
      await expect(page.getByRole('dialog')).toBeVisible();
      if (dialog === '/') {
        await page.keyboard.type('e');
        await expect(page.locator('.result').first()).toBeVisible();
      }
      found.push(...(await audit(page)).map((v) => `dialog ${dialog}: ${v}`));
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    expect(found).toEqual([]);
  });
}
