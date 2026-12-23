import { test as base, expect, Page } from '@playwright/test';

// Wednesday 6 Jan 2027, 10:00. The sample week then holds a weekly "Mock test"
// on Sundays 2–5 pm, starting Sunday 3 Jan.
export const NOW = new Date('2027-01-06T10:00:00');

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

export async function open(page: Page, hash = '') {
  await page.clock.install({ time: NOW });
  await page.goto(`/${hash}`);
  await expect(page.locator('.grid')).toBeVisible();
}

export const col = (page: Page, day: string) => page.locator(`.day-col[data-day="${day}"]`);
export const eventIn = (page: Page, day: string, title: string) => col(page, day).locator('.event', { hasText: title });


/** Every test fails if the page logs an error or throws. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors = watchErrors(page);
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});
