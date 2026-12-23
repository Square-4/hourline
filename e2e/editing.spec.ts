import { expect } from '@playwright/test';
import { at, choose, col, drag, eventIn, open, test } from './helpers';

const WEEK = '#/week/2027-01-06';

test('"e" after a keyboard move opens the event with its new time', async ({ page }) => {
  await open(page, WEEK);
  await eventIn(page, '2027-01-08', 'Walk').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('e');
  await expect(page.getByLabel('Starts')).toHaveValue('18:15');
});

test('undo with z also retires the Undo button, so one action is undone once', async ({ page }) => {
  await open(page, WEEK);
  await eventIn(page, '2027-01-08', 'Walk').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:30pm/);
  await page.keyboard.press('z');
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:15pm/);
  await expect(page.getByText('Undone')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6pm/);
  await page.keyboard.press('Control+z');
  await expect(page.getByText('Nothing to undo')).toBeVisible();
  await page.keyboard.press('Control+y');
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:15pm/);
});

test('a moved occurrence keeps its place when all events are renamed', async ({ page }) => {
  await open(page, WEEK);
  await eventIn(page, '2027-01-03', 'Mock test').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await choose(page, 'This event');
  await expect(eventIn(page, '2027-01-04', 'Mock test')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByLabel('Title').fill('Full test');
  await page.keyboard.press('Control+s');
  await choose(page, 'All events');
  await expect(eventIn(page, '2027-01-04', 'Full test')).toBeVisible();
  await page.keyboard.press('j');
  await expect(eventIn(page, '2027-01-10', 'Full test')).toBeVisible();
});

test('a daily or weekday event dragged to another day moves alone and never vanishes', async ({ page }) => {
  await open(page, WEEK);
  await page.locator('.grid-scroll').evaluate((el) => (el.scrollTop = 200));
  await drag(page, await at(page, '2027-01-08', 6.3), await at(page, '2027-01-09', 6.3));
  await expect(page.getByText('Moved this event only')).toBeVisible();
  await expect(eventIn(page, '2027-01-09', 'Physics revision')).toBeVisible();
  await expect(eventIn(page, '2027-01-08', 'Physics revision')).toHaveCount(0);
  await expect(eventIn(page, '2027-01-07', 'Physics revision')).toBeVisible();
});

test('resizing with the bottom edge changes only the end', async ({ page }) => {
  await open(page, WEEK);
  const box = (await eventIn(page, '2027-01-08', 'Walk').boundingBox())!;
  const edge = { x: box.x + 20, y: box.y + box.height - 3 };
  await drag(page, edge, { x: edge.x, y: edge.y + 48 });
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6pm – 7:45pm/);
});

test('Esc cancels a drag, and the click that follows does nothing', async ({ page }) => {
  await open(page, WEEK);
  await drag(page, await at(page, '2027-01-08', 18.3), await at(page, '2027-01-07', 15), false);
  await expect(eventIn(page, '2027-01-07', 'Walk')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(eventIn(page, '2027-01-07', 'Walk')).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6pm – 6:45pm/);
});

test('scrolling in the middle of a drag keeps the event under the pointer', async ({ page }) => {
  await open(page, WEEK);
  const from = await at(page, '2027-01-08', 18.25);
  await drag(page, from, { x: from.x, y: from.y - 10 }, false);
  await page.mouse.wheel(0, -96); // two hours up
  await page.waitForTimeout(200);
  await page.mouse.move(from.x, from.y);
  await page.mouse.up();
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /4pm – 4:45pm/);
});

test('dragging to the top edge scrolls up to the early hours', async ({ page }) => {
  await open(page, WEEK);
  const top = (await page.locator('.grid-scroll').boundingBox())!;
  const from = await at(page, '2027-01-08', 18.25);
  await drag(page, from, { x: from.x, y: top.y + 4 }, false);
  await expect.poll(() => page.locator('.grid-scroll').evaluate((el) => el.scrollTop)).toBe(0);
  await page.mouse.up();
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /, 12am – 12:45am/);
});

test('changing the start keeps the length', async ({ page }) => {
  await open(page, WEEK);
  await eventIn(page, '2027-01-06', 'Chemistry lecture').click();
  await page.getByLabel('Starts').fill('15:00');
  await expect(page.getByLabel('Ends')).toHaveValue('17:00');
  await page.getByLabel('Ends').fill('15:30');
  await page.getByLabel('Starts').fill('23:45');
  await expect(page.getByLabel('Ends')).toHaveValue('23:59');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(eventIn(page, '2027-01-06', 'Chemistry lecture')).toHaveAttribute('aria-label', /11:45pm – 12am/);
});

test('"every weekday" cannot start on a Saturday', async ({ page }) => {
  await open(page, WEEK);
  await page.keyboard.press('c');
  await page.getByLabel('Date', { exact: true }).fill('2027-01-09');
  await page.getByRole('combobox', { name: 'Repeat' }).selectOption('weekdays');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('alert')).toContainText('Monday to Friday');
});

test('delete asks for the scope and one undo brings everything back', async ({ page }) => {
  await open(page, '#/week/2027-01-10');
  await eventIn(page, '2027-01-10', 'Mock test').focus();
  await page.keyboard.press('Delete');
  await choose(page, 'All events');
  await expect(page.locator('.event', { hasText: 'Mock test' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(eventIn(page, '2027-01-10', 'Mock test')).toBeVisible();
});

test('titles are shown as text, never run as code', async ({ page }) => {
  await open(page, WEEK);
  await page.keyboard.press('c');
  await page.getByLabel('Title').fill('<img src=x onerror=alert(1)> 数学 🎯');
  await page.keyboard.press('Enter');
  await expect(page.locator('.event', { hasText: '<img src=x onerror=alert(1)> 数学 🎯' })).toBeVisible();
  await expect(page.locator('.event img')).toHaveCount(0);
});

test('ten events in the same hour all stay inside the day and can be clicked', async ({ page }) => {
  await open(page, '#/day/2027-01-10');
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('c');
    await page.getByLabel('Title').fill(`E${i}`);
    await page.getByLabel('Starts').fill('09:00');
    await page.keyboard.press('Enter');
    await expect(eventIn(page, '2027-01-10', `E${i}`)).toBeVisible();
  }
  const day = (await col(page, '2027-01-10').boundingBox())!;
  const boxes = await Promise.all(Array.from({ length: 10 }, (_, i) => eventIn(page, '2027-01-10', `E${i}`).boundingBox()));
  for (const b of boxes) expect(b!.x + b!.width).toBeLessThanOrEqual(day.x + day.width);
  expect(new Set(boxes.map((b) => Math.round(b!.x))).size).toBe(10);
  await eventIn(page, '2027-01-10', 'E7').click();
  await expect(page.getByLabel('Title')).toHaveValue('E7');
});
