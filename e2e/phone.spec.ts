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

for (const view of ['week', 'month', '3day', 'schedule', 'day']) {
  test(`${view} view fits a phone`, async ({ page }) => {
    await open(page, `#/${view}/2027-01-06`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(wide).toBe(0);
    await expect(page.getByRole('button', { name: 'Create event' })).toBeInViewport();
  });
}

test('press and hold drags an event; a quick swipe does not', async ({ page }) => {
  await page.goto('/#/3day/2027-01-06');
  await page.getByRole('button', { name: 'Create event' }).tap();
  await page.getByLabel('Title').fill('Hold me');
  await page.getByLabel('Date', { exact: true }).fill('2027-01-06');
  await page.getByLabel('Starts').fill('09:00');
  await page.getByRole('button', { name: 'Save' }).tap();
  const box = col(page, '2027-01-06').locator('.event', { hasText: 'Hold me' });
  await expect(box).toBeVisible();
  await page.waitForTimeout(300);
  const b = (await box.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + 20;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, px?: number, py?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: px === undefined ? [] : [{ x: px, y: py! }] });

  await touch('touchStart', x, y);
  await touch('touchMove', x, y - 40);
  await touch('touchMove', x, y - 60);
  await touch('touchEnd');
  await expect(box).toHaveAttribute('aria-label', /9am – 10am/);

  const c = (await box.boundingBox())!;
  const top = c.y + 20;
  await touch('touchStart', x, top);
  await page.waitForTimeout(500);
  for (let i = 1; i <= 8; i++) await touch('touchMove', x, top + i * 12);
  await touch('touchEnd');
  await expect(box).toHaveAttribute('aria-label', /11am – 12pm/);
});

test('the menu opens, picks a date and closes', async ({ page }) => {
  await open(page, '#/3day/2027-01-06');
  await page.getByRole('button', { name: 'Main menu' }).tap();
  await page.getByRole('button', { name: 'Wednesday, 20 January 2027' }).tap();
  await expect(page).toHaveURL(/#\/3day\/2027-01-20$/);
  await expect(page.getByRole('button', { name: 'Previous month' })).toBeHidden();
});

test('even 320px has no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const view of ['3day', 'week', 'month', 'schedule']) {
    await open(page, `#/${view}/2027-01-06`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), view).toBe(320);
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
  }
});
