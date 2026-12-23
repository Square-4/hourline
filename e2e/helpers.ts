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
  await expect(page.locator('.grid, .month, .schedule, .empty').first()).toBeVisible();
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

/** Drag from the middle of a box to a point, with a real mouse. */
export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, drop = true) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  if (drop) await page.mouse.up();
}

/** A point in a day column at an hour, e.g. 15.5 for 3:30 pm. */
export async function at(page: Page, day: string, hour: number) {
  const box = (await col(page, day).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + (box.height / 24) * hour + 1 };
}

export const choose = async (page: Page, scope: string) => {
  await page.getByLabel(scope, { exact: true }).check();
  await page.getByRole('button', { name: 'OK' }).click();
};
