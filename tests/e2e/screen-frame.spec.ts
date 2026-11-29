import { expect, test, type Page } from '@playwright/test';

const open = (page: Page, hash: string, seed = 'fiction') =>
  page.goto(`/?seed=${seed}&today=2026-11-28#${hash}`);

test('the tab bar is pinned to the bottom of the viewport and the page scrolls above it', async ({
  page,
}) => {
  await open(page, '/home');
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(nav).toBeVisible();
  const box = await nav.boundingBox();
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(844);
  // The scrolling region is inside the main landmark, never wider than the screen.
  const region = await page.evaluate(() => {
    const el = document.querySelector('main > .content, main > div') as HTMLElement | null;
    return el
      ? {
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          bottom: el.getBoundingClientRect().bottom,
        }
      : null;
  });
  expect(region).not.toBeNull();
  expect(region!.scrollWidth).toBeLessThanOrEqual(region!.clientWidth);
  expect(region!.bottom).toBeLessThanOrEqual(box!.y + 1);
});

test('a screen has exactly one main landmark, with the tab bar outside it', async ({ page }) => {
  await open(page, '/table');
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.locator('main nav')).toHaveCount(0);
});

test('sub-screens highlight the tab they belong to, as in the mockups', async ({ page }) => {
  const current = async (hash: string, name: string) => {
    await open(page, hash);
    await expect(page.locator('nav [aria-current="page"]')).toHaveText(name);
  };
  await current('/settings/incomes', 'Tableau');
  await current('/settings/scenarios', 'Simuler');
  await current('/settings/events', 'Réglages');
  await current('/today', 'Accueil');
  await current('/curve', 'Accueil');
});
