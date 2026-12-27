import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, hash: string) => {
  await page.goto(`/?seed=fiction&today=2026-11-28#${hash}`);
  await expect(page.locator('[data-screen]').first()).toBeVisible();
};
/** A screen with a progress bar: the steps of the onboarding. */
const STEP = '/onboarding/income';
const animationNames = (page: Page) =>
  page.evaluate(() => {
    const name = (sel: string) => {
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el).animationName : null;
    };
    return {
      screen: name('[data-screen] > main > .content'),
      bar: name('[role="progressbar"] > div'),
    };
  });

test.describe('motion', () => {
  test('with motion allowed, screens ease in and bars fill', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, '/home');
    expect((await animationNames(page)).screen).toBe('screen-in');
    await open(page, STEP);
    expect((await animationNames(page)).bar).toMatch(/fill-in$/);
  });

  test('with reduced motion, nothing is animated and nothing moves when pressed', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, '/home');
    expect(await animationNames(page)).toEqual({ screen: 'none', bar: null });
    await open(page, STEP);
    expect((await animationNames(page)).bar).toBe('none');
    await open(page, '/home');
    const button = page.locator('[data-screen="Home"] main button').first();
    await button.hover();
    await page.mouse.down();
    expect(await button.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    await page.mouse.up();
  });

  test('a pressed button sinks into its shadow, and is back to rest afterwards', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, '/simulate');
    const button = page.getByRole('button', { name: '50 €', exact: true });
    const rest = await button.evaluate((el) => getComputedStyle(el).transform);
    expect(rest).toBe('none');
    await button.hover();
    await page.mouse.down();
    await expect
      .poll(() => button.evaluate((el) => getComputedStyle(el).transform))
      .toBe('matrix(1, 0, 0, 1, 2, 2)');
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await expect.poll(() => button.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  });

  test('the end state of the animations is the static design', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, '/home');
    await page.waitForTimeout(1200);
    const end = await page.evaluate(() => {
      const content = document.querySelector('[data-screen] > main > .content')!;
      return {
        opacity: getComputedStyle(content).opacity,
        transform: getComputedStyle(content).transform,
      };
    });
    expect(end).toEqual({ opacity: '1', transform: 'none' });
  });
});
