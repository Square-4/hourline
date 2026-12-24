import { expect, Page } from '@playwright/test';
import { open, test } from './helpers';

/** Small seeded random numbers, so a failure can be repeated. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const KEYS = [
  'j', 'k', 'n', 'p', 't', 'd', 'w', 'm', 'x', 'a', '1', '2', '3', '4', '5', 'c', 'z', 'z', 'Shift+Z', '/', '?', 'e',
  'Escape', 'Escape', 'Enter', 'Tab', 'Tab', 'Shift+Tab', 'Delete', 'Backspace', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Alt+ArrowUp', 'Alt+ArrowDown', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'Alt+Shift+ArrowUp', 'Alt+Shift+ArrowDown', 'Control+z', 'Control+y', 'Control+s', 'Space',
];

const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('hourline', 1);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('state');
          get.onsuccess = () => (req.result.close(), resolve(get.result));
        };
      }),
  );

for (const seed of [1, 2, 3]) {
  test(`random keys, clicks and drags never break it (seed ${seed})`, async ({ page }) => {
    test.setTimeout(90_000);
    const r = random(seed);
    await open(page, '#/week/2027-01-06');
    const point = () => [r() * 1440, r() * 900] as const;
    for (let i = 0; i < 250; i++) {
      const what = r();
      if (what < 0.6) await page.keyboard.press(KEYS[Math.floor(r() * KEYS.length)]);
      else if (what < 0.75) await page.mouse.click(...point());
      else if (what < 0.95) {
        await page.mouse.move(...point());
        await page.mouse.down();
        await page.mouse.move(...point(), { steps: 3 });
        if (r() < 0.2) await page.keyboard.press('Escape');
        await page.mouse.up();
      } else await page.mouse.wheel(0, (r() - 0.5) * 800);
    }
    await expect(page.getByText('Something went wrong')).toHaveCount(0);
    await expect(page.locator('.is-moving, .is-target')).toHaveCount(0); // no half-finished drag

    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    const before = await saved(page);
    await page.goto('/#/month/2027-01-06');
    await page.reload();
    await expect(page.locator('.month')).toBeVisible();
    await expect(page.getByText('could not be read')).toHaveCount(0);
    expect(await saved(page)).toEqual(before);
  });
}
