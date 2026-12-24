import { expect } from '@playwright/test';
import { at, eventIn, open, test } from './helpers';

const WEEK = '#/week/2027-01-06';

/** Add an event through the editor. */
const add = async (page: import('@playwright/test').Page, title: string, day: string, from: string, to: string) => {
  await page.keyboard.press('c');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Date', { exact: true }).fill(day);
  await page.getByLabel('Starts').fill(from);
  await page.getByLabel('Ends').fill(to);
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

test('shortcuts still work after choosing a view from the menu', async ({ page }) => {
  await open(page, WEEK);
  await page.getByRole('combobox', { name: 'View' }).selectOption('month');
  await page.getByRole('combobox', { name: 'View' }).focus();
  await page.keyboard.press('j');
  await expect(page).toHaveURL(/#\/month\/2027-02-01$/);
  await page.keyboard.press('w');
  await expect(page).toHaveURL(/#\/week\/2027-02-01$/);
});

test('selecting text and letting go outside the dialog does not close it', async ({ page }) => {
  await open(page, WEEK);
  await page.keyboard.press('c');
  await page.getByLabel('Title').fill('A title I am still typing');
  const box = (await page.getByLabel('Title').boundingBox())!;
  await page.mouse.move(box.x + 120, box.y + 15);
  await page.mouse.down();
  await page.mouse.move(box.x - 200, box.y + 15, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByLabel('Title')).toHaveValue('A title I am still typing');
  await page.mouse.click(20, 400); // a real click outside still closes it
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('month: the arrow keys pass over events hidden behind "+N more"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 620 });
  await open(page, '#/month/2027-01-06');
  const day = (d: string) => page.locator(`.month-day[data-day="${d}"]`);
  await expect(day('2027-01-06').locator('.more')).toBeVisible();
  await day('2027-01-06').locator('.chip').last().focus();
  await page.keyboard.press('ArrowDown');
  await expect(day('2027-01-07').locator('.chip').first()).toBeFocused();
});

test('month: moving an event into a full day keeps the focus there', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 620 });
  await open(page, '#/month/2027-01-06');
  await add(page, 'Late', '2027-01-07', '20:00', '21:00');
  await page.locator('.month-day[data-day="2027-01-07"] .chip', { hasText: 'Late' }).focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page.locator('.month-day[data-day="2027-01-06"] .more')).toBeFocused();
});

test('month: drag an event to another day with the mouse', async ({ page }) => {
  await open(page, '#/month/2027-01-06');
  const chip = page.locator('.month-day[data-day="2027-01-08"] .chip', { hasText: 'Walk' });
  const a = (await chip.boundingBox())!;
  const b = (await page.locator('.month-day[data-day="2027-01-20"]').boundingBox())!;
  await page.mouse.move(a.x + 30, a.y + 8);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y + 80, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.month-day[data-day="2027-01-20"] .chip', { hasText: 'Walk' })).toBeFocused();
  await page.keyboard.press('z');
  await expect(chip).toBeVisible();
});

test('letting go after only scrolling drops the event under the pointer', async ({ page }) => {
  await open(page, WEEK);
  const from = await at(page, '2027-01-08', 18.25);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y - 8);
  await page.mouse.move(from.x, from.y);
  await page.mouse.wheel(0, -96); // two hours up, pointer stays still
  await page.waitForTimeout(250);
  await page.mouse.up();
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /4pm – 4:45pm/);
});

test('deleting from the keyboard moves the focus to the next event', async ({ page }) => {
  await open(page, WEEK);
  await eventIn(page, '2027-01-06', 'Doubt session').focus();
  await page.keyboard.press('Delete');
  await expect(eventIn(page, '2027-01-06', 'Lunch')).toBeFocused();
});

test('an event cannot be moved past the last supported year and lose the calendar', async ({ page }) => {
  await open(page, '#/week/2199-12-31');
  await add(page, 'Last day', '2199-12-31', '09:00', '10:00');
  await eventIn(page, '2199-12-31', 'Last day').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(eventIn(page, '2199-12-31', 'Last day')).toBeVisible();
  await page.reload();
  await expect(page.getByText('could not be read')).toHaveCount(0);
  await expect(eventIn(page, '2199-12-31', 'Last day')).toBeVisible();
});

test('the menu button hides and shows the sidebar on a wide screen', async ({ page }) => {
  await open(page, WEEK);
  const mini = page.getByRole('button', { name: 'Previous month' });
  await expect(mini).toBeVisible();
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(mini).toBeHidden();
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(mini).toBeVisible();
});

test('saving starts working again after a failed save', async ({ page }) => {
  await open(page, WEEK);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = put; // fails once
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await eventIn(page, '2027-01-08', 'Walk').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByText('changes will be lost')).toBeVisible();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByText('changes will be lost')).toHaveCount(0);
  await page.reload();
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:30pm/);
});

test('the shortcut list opens at the top on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await open(page, WEEK);
  await page.keyboard.press('?');
  await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeInViewport();
});

test('opens without a connection after the first visit', async ({ page, context }) => {
  await open(page, WEEK);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await context.setOffline(true);
  await page.reload();
  await expect(eventIn(page, '2027-01-08', 'Walk')).toBeVisible();
});

test('15-minute events can be read, and back-to-back ones sit side by side', async ({ page }) => {
  await open(page, WEEK);
  await add(page, 'Call A', '2027-01-09', '09:00', '09:15');
  await add(page, 'Call B', '2027-01-09', '09:15', '09:30');
  const a = (await eventIn(page, '2027-01-09', 'Call A').boundingBox())!;
  const b = (await eventIn(page, '2027-01-09', 'Call B').boundingBox())!;
  expect(a.height).toBeGreaterThanOrEqual(23.5);
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1);
  await expect(eventIn(page, '2027-01-09', 'Call A')).toHaveAttribute('aria-label', /9am – 9:15am/);
});

test('a page brought back with the Back button shows what other tabs changed', async ({ page }) => {
  await open(page, WEEK);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open('hourline', 1);
        req.onsuccess = () => {
          const tx = req.result.transaction('kv', 'readwrite');
          const event = { id: 'x', title: 'From elsewhere', day: '2027-01-05', start: 600, end: 660, color: 'sky' };
          tx.objectStore('kv').put({ version: 1, events: [event] }, 'state');
          tx.oncomplete = () => (req.result.close(), resolve());
        };
      }),
  );
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(eventIn(page, '2027-01-05', 'From elsewhere')).toBeVisible();
  await expect(page.locator('.event')).toHaveCount(1);
});
