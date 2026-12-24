import { expect } from '@playwright/test';
import { eventIn, open, test } from './helpers';

const WEEK = '#/week/2027-01-06';

/** Overwrite what Hourline saved. */
const putRaw = (value: unknown) =>
  new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('hourline', 1);
    req.onsuccess = () => {
      const tx = req.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, 'state');
      tx.oncomplete = () => (req.result.close(), resolve());
      tx.onerror = () => reject(tx.error);
    };
  });

test('two tabs stay in step', async ({ page, context }) => {
  await open(page, WEEK);
  const other = await context.newPage();
  await open(other, WEEK);
  await eventIn(page, '2027-01-08', 'Walk').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(eventIn(other, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:15pm/);
  // The first tab deletes what the second is editing: nothing breaks or comes back.
  await eventIn(other, '2027-01-08', 'Walk').click();
  await eventIn(page, '2027-01-08', 'Walk').focus();
  await page.keyboard.press('Delete');
  await expect(eventIn(other, '2027-01-08', 'Walk')).toHaveCount(0);
  await other.getByLabel('Title').fill('Run');
  await other.getByRole('button', { name: 'Save' }).click();
  await expect(other.getByText('changed in another tab')).toBeVisible();
  await expect(eventIn(other, '2027-01-08', 'Run')).toHaveCount(0);
});

test('a change survives a reload straight after it, ten times in a row', async ({ page }) => {
  await open(page, WEEK);
  for (let i = 1; i <= 10; i++) {
    await eventIn(page, '2027-01-08', 'Walk').focus();
    await page.keyboard.press('Alt+Shift+ArrowDown'); // 15 minutes longer
    await page.reload();
    const end = 18 * 60 + 45 + i * 15;
    const label = `${Math.floor(end / 60) - 12}${end % 60 ? `:${end % 60}` : ''}pm,`;
    await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', new RegExp(`– ${label}`));
  }
});

test('blocked storage: says so and keeps working', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: { open: () => { throw new Error('blocked'); } } });
  });
  await open(page, WEEK);
  await expect(page.getByText('blocking storage')).toBeVisible();
  await eventIn(page, '2027-01-08', 'Walk').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:15pm/);
});

test('full storage: says so and keeps working', async ({ page }) => {
  await open(page, WEEK);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await eventIn(page, '2027-01-08', 'Walk').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByText('changes will be lost')).toBeVisible();
  await expect(eventIn(page, '2027-01-08', 'Walk')).toHaveAttribute('aria-label', /6:15pm/);
});

for (const [name, value] of [
  ['another version', { version: 99, events: [] }],
  ['damaged records', { version: 1, events: [{ id: 'x', title: 'x', day: 'soon', start: 'a', end: null, color: 'teal' }] }],
  ['a series without its skip list', { version: 1, events: [{ id: 'x', title: 'x', day: '2027-01-06', start: 0, end: 60, color: 'teal', repeat: { freq: 'daily' } }] }],
  ['plain text', 'hello'],
] as const) {
  test(`unreadable saved data (${name}): starts fresh and keeps a copy`, async ({ page }) => {
    await open(page, WEEK);
    await page.evaluate(putRaw, value);
    await page.reload();
    await expect(page.getByText('could not be read')).toBeVisible();
    await expect(eventIn(page, '2027-01-08', 'Walk')).toBeVisible();
    const keys = await page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const req = indexedDB.open('hourline', 1);
          req.onsuccess = () => {
            const all = req.result.transaction('kv').objectStore('kv').getAllKeys();
            all.onsuccess = () => (req.result.close(), resolve(all.result.map(String)));
          };
        }),
    );
    expect(keys.some((k) => k.startsWith('backup-'))).toBe(true);
  });
}

test('an empty calendar stays empty and says what to do', async ({ page }) => {
  await open(page, WEEK);
  await page.evaluate(putRaw, { version: 1, events: [] });
  await page.reload();
  await expect(page.getByText('Nothing planned here')).toBeVisible();
  await expect(page.locator('.event')).toHaveCount(0);
});

test('works with 2,000 events', async ({ page }) => {
  await open(page, WEEK);
  const events = Array.from({ length: 2000 }, (_, i) => ({
    id: `e${i}`,
    title: `Event ${i}`,
    day: `2027-01-${String(1 + (i % 28)).padStart(2, '0')}`,
    start: (i * 45) % 1380,
    end: ((i * 45) % 1380) + 60,
    color: 'sky',
    ...(i % 10 === 0 ? { repeat: { freq: 'weekly', skip: [] } } : {}),
  }));
  await page.evaluate(putRaw, { version: 1, events });
  await page.reload();
  await expect(page.locator('.event').first()).toBeVisible();
  await page.keyboard.press('m');
  await expect(page.locator('.month .more').first()).toBeVisible();
  await page.keyboard.press('/');
  await page.keyboard.type('Event 1999');
  await expect(page.getByText('1 result')).toBeVisible();
});
