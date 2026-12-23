import { expect } from '@playwright/test';
import { col, open, test } from './helpers';

test('fits 390px with no sideways scroll and shows the label', async ({ page }) => {
  await open(page);
  await expect(page.locator('.day-col')).toHaveCount(3);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
  await expect(page.getByText('Not affiliated with Google.')).toBeVisible();
});

test('a tap on empty time opens a one-hour event', async ({ page }) => {
  // No fake clock here: touch taps wait on real frames.
  await page.goto('/#/3day/2027-01-07');
  const day = col(page, '2027-01-08');
  await expect(day).toBeVisible();
  const height = (await day.boundingBox())!.height;
  await day.tap({ position: { x: 20, y: (height / 24) * 9 + 5 } });
  await expect(page.getByLabel('Starts')).toHaveValue('09:00');
  await expect(page.getByLabel('Ends')).toHaveValue('10:00');
});
