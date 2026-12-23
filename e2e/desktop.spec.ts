import { expect } from '@playwright/test';
import { col, eventIn, open, test } from './helpers';

test('moves the Sunday mock test to Saturday "from next week on", then undoes it', async ({ page }) => {
  await open(page, '#/week/2027-01-10');
  const mock = eventIn(page, '2027-01-10', 'Mock test');
  await mock.scrollIntoViewIfNeeded();
  const box = await mock.boundingBox();
  const target = await col(page, '2027-01-16').boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + 20);
  await page.mouse.down();
  await page.mouse.move(target!.x + target!.width / 2, box!.y + 20, { steps: 12 });
  await page.mouse.up();

  await page.getByLabel('This and following events').check();
  await page.getByRole('button', { name: 'OK' }).click();

  await expect(eventIn(page, '2027-01-16', 'Mock test')).toBeVisible();
  await expect(eventIn(page, '2027-01-10', 'Mock test')).toHaveCount(0);
  await page.keyboard.press('k');
  await expect(eventIn(page, '2027-01-03', 'Mock test')).toBeVisible(); // earlier weeks untouched
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await expect(eventIn(page, '2027-01-23', 'Mock test')).toBeVisible(); // later weeks moved

  await page.keyboard.press('k');
  await page.keyboard.press('z'); // one undo reverts the whole split
  await expect(eventIn(page, '2027-01-10', 'Mock test')).toBeVisible();
  await expect(eventIn(page, '2027-01-16', 'Mock test')).toHaveCount(0);

  await page.keyboard.press('Shift+Z'); // redo, then it must survive a reload
  await expect(eventIn(page, '2027-01-16', 'Mock test')).toBeVisible();
  await page.reload();
  await expect(eventIn(page, '2027-01-16', 'Mock test')).toBeVisible();
  await page.keyboard.press('k');
  await expect(eventIn(page, '2027-01-03', 'Mock test')).toBeVisible();
});

test('creates an event from the keyboard and keeps it after a reload', async ({ page }) => {
  await open(page);
  await page.keyboard.press('c');
  await page.getByLabel('Title').fill('Biology NCERT');
  await page.keyboard.press('Enter');
  await expect(page.locator('.event', { hasText: 'Biology NCERT' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.event', { hasText: 'Biology NCERT' })).toBeVisible();
});

test('refuses an end time before the start time', async ({ page }) => {
  await open(page);
  await page.keyboard.press('c');
  await page.getByLabel('Starts').fill('15:00');
  await page.getByLabel('Ends').fill('14:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toHaveText('The end time must be after the start time.');
});

test('drag on empty time opens a new event for that span', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  const thu = await col(page, '2027-01-07').boundingBox();
  const hour = thu!.height / 24;
  await page.mouse.move(thu!.x + 40, thu!.y + hour * 15 + 2);
  await page.mouse.down();
  await page.mouse.move(thu!.x + 40, thu!.y + hour * 17, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('Starts')).toHaveValue('15:00');
  await expect(page.getByLabel('Ends')).toHaveValue('17:00');
});

test('moves an event from the keyboard', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  const walk = eventIn(page, '2027-01-08', 'Walk');
  await walk.focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:15pm – 7pm/);
  await page.keyboard.press('Alt+ArrowRight');
  // The focus follows the event to its new day, and into the next week.
  await expect(eventIn(page, '2027-01-09', 'Walk')).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page).toHaveURL(/2027-01-10$/);
  await expect(eventIn(page, '2027-01-10', 'Walk')).toBeFocused();
});

test('keeps the view and date in the URL', async ({ page }) => {
  await open(page, '#/day/2027-01-08');
  await expect(page.locator('.day-col')).toHaveCount(1);
  await page.keyboard.press('w');
  await expect(page).toHaveURL(/#\/week\/2027-01-08$/);
  await expect(page.locator('.day-col')).toHaveCount(7);
});

test('turns animation off when reduced motion is asked for', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const duration = await page.locator('.event').first().evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration.split(',').every((d) => parseFloat(d) === 0)).toBe(true);
});

test('quick repeated range keys never lose a step', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await expect(page).toHaveURL(/#\/week\/2027-01-27$/);
  await page.keyboard.press('k');
  await page.keyboard.press('k');
  await expect(page).toHaveURL(/#\/week\/2027-01-13$/);
});
