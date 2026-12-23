import { expect } from '@playwright/test';
import { eventIn, open, test } from './helpers';

test('month view shows events, "+N more" and opens a day', async ({ page }) => {
  await open(page, '#/month/2027-01-06');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('January 2027');
  await expect(page.locator('.month-day')).toHaveCount(42);
  const wed = page.locator('.month-day[data-day="2027-01-06"]');
  await expect(wed.locator('.chip').first()).toBeVisible();
  // Nothing may be cut off: every chip sits inside its day.
  const cut = await page.locator('.month-day').evaluateAll((cells) => cells.filter((c) => c.scrollHeight > c.clientHeight + 1).length);
  expect(cut).toBe(0);
  await page.setViewportSize({ width: 1440, height: 620 });
  await expect(wed.locator('.more')).toBeVisible();
  await wed.locator('.more').click();
  await expect(page).toHaveURL(/#\/day\/2027-01-06$/);
  await expect(page.locator('.day-col')).toHaveCount(1);
});

test('month view: arrows, keyboard move, undo, and next month', async ({ page }) => {
  await open(page, '#/month/2027-01-06');
  const walk = page.locator('.month-day[data-day="2027-01-08"] .chip', { hasText: 'Walk' });
  await walk.focus();
  await page.keyboard.press('Alt+ArrowRight');
  const moved = page.locator('.month-day[data-day="2027-01-09"] .chip', { hasText: 'Walk' });
  await expect(moved).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.month-day[data-day="2027-01-10"] .chip')).toBeFocused();
  await page.keyboard.press('z');
  await expect(walk).toBeVisible();
  await page.keyboard.press('j');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('February 2027');
});

test('schedule view lists days with events only', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  await page.keyboard.press('a');
  await expect(page).toHaveURL(/#\/schedule\/2027-01-06$/);
  const headings = page.locator('.schedule h2');
  await expect(headings.first()).toContainText('(today)');
  await expect(page.locator('.schedule section[data-day="2027-01-09"]')).toHaveCount(0); // free Saturday
  await page.locator('.row', { hasText: 'Walk' }).click();
  await expect(page.getByLabel('Title')).toHaveValue('Walk');
});

test('search finds, says when nothing matches, and jumps to the event', async ({ page }) => {
  await open(page, '#/week/2027-03-03');
  await page.keyboard.press('/');
  const box = page.getByRole('searchbox', { name: 'Search events' });
  await expect(box).toBeFocused();
  await page.keyboard.type('zzz');
  await expect(page.getByText('No events match “zzz”.')).toBeVisible();
  await box.fill('mock');
  await expect(page.getByText('1 result')).toBeVisible();
  await page.keyboard.press('Escape'); // one Esc closes it, even with text typed
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('/');
  await page.keyboard.type('mock');
  await expect(page.getByText('1 result')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(eventIn(page, '2027-01-10', 'Mock test')).toBeFocused();
});

test('closing a dialog puts the focus back where it was', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  const walk = eventIn(page, '2027-01-08', 'Walk');
  await walk.focus();
  for (const key of ['Enter', '?', '/']) {
    await page.keyboard.press(key);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(walk).toBeFocused();
  }
});

test('arrow keys walk between events in the week', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  await eventIn(page, '2027-01-03', 'Mock test').focus();
  await page.keyboard.press('ArrowRight');
  await expect(eventIn(page, '2027-01-04', 'Physics revision')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(eventIn(page, '2027-01-05', 'Physics revision')).toBeFocused();
});

test('every shortcut in the help sheet that changes the view works', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  for (const [key, view] of [['1', 'day'], ['2', 'week'], ['3', 'month'], ['4', '3day'], ['5', 'schedule'], ['d', 'day'], ['w', 'week'], ['m', 'month'], ['x', '3day'], ['a', 'schedule']]) {
    await page.keyboard.press(key);
    await expect(page).toHaveURL(new RegExp(`#/${view}/2027-01-06$`));
  }
});

test('back and forward, and bad links, always land on a working screen', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  await page.keyboard.press('j');
  await page.keyboard.press('m');
  await page.goBack();
  await expect(page).toHaveURL(/#\/week\/2027-01-13$/);
  await page.goForward();
  await expect(page.locator('.month')).toBeVisible();
  for (const bad of ['#/week/9999-12-31', '#/week/2027-02-30', '#/nope/nope', '#/month/0000-00-00']) {
    await page.evaluate((h) => (location.hash = h), bad);
    await expect(page).toHaveURL(/#\/(week|month)\/2027-01-06$/);
    await expect(page.locator('.grid, .month')).toBeVisible();
  }
});

test('the now line and "today" move on at midnight', async ({ page }) => {
  await open(page, '#/week/2027-01-06');
  await expect(page.locator('.day-col[data-day="2027-01-06"] .now-line')).toBeVisible();
  await page.clock.fastForward('14:01:00');
  await expect(page.locator('.day-col[data-day="2027-01-07"] .now-line')).toHaveCount(1);
  await expect(page.locator('.day-col[data-day="2027-01-06"] .now-line')).toHaveCount(0);
});
