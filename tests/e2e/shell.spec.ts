import { expect, test } from '@playwright/test';

test('first launch with no budget lands on the welcome screen (placeholder until built)', async ({
  page,
}) => {
  await page.goto('/?seed=none');
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('[data-screen]')).toBeVisible();
});

test('a stored budget lands on the home screen', async ({ page }) => {
  await page.goto('/?seed=fiction');
  await expect(page).toHaveURL(/#\/home$/);
});

test('pseudo-locale and test seed hooks are available in the test build', async ({ page }) => {
  await page.goto('/?seed=fiction&lang=xx#/home');
  await expect(page.locator('[data-screen]')).toBeVisible();
});

test('an unknown path shows a not-found screen instead of a blank page', async ({ page }) => {
  await page.goto('/?seed=fiction#/does-not-exist');
  await expect(page.locator('[data-screen="NotFound"]')).toBeVisible();
});

test('the component catalogue still opens', async ({ page }) => {
  await page.goto('/#/catalog');
  await expect(page.getByRole('heading', { name: 'Catalogue des composants' })).toBeVisible();
});

test('without a seed, data survives a reload even in a test build', async ({ page }) => {
  // Store a budget on the device, then come back without any hook.
  await page.goto('/?seed=fiction&storage=local#/home');
  await expect(page.locator('[data-screen="Home"]')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('[data-screen="Home"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-screen="Home"]')).toBeVisible();
});
