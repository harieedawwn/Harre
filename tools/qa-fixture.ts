import { test as base, expect } from '@playwright/test';

// Zero-vision QA gate: fail automatically on any console/runtime error
export const test = base.extend({
  page: async ({ page }, use) => {
    const errs: string[] = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push(`${e.name}: ${e.message}`));
    await use(page);
    expect(errs, 'Console / runtime errors').toEqual([]);
  },
});

export async function assertNoOverflowOrClip(page: import('@playwright/test').Page) {
  const r = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    clipped: [...document.querySelectorAll('[data-no-clip]')].some(
      el => el.scrollWidth > el.clientWidth + 1
    ),
  }));
  expect(r, 'Layout overflow/clipping').toEqual({ overflowX: false, clipped: false });
}
// Tip: add shortened viewports in playwright.config.ts for Zalo/FB in-app browsers:
//   { name: 'inapp-ios', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 664 } } }
//   { name: 'inapp-android', use: { ...devices['Pixel 7'], viewport: { width: 393, height: 690 } } }
