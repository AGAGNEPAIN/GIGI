import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  openScreen,
} from './helpers';

const SEED = { seed: 'table-categories' };
const housing = (page: Page) => page.getByRole('button', { name: /^Logement/ });
const rent = (page: Page) => page.getByRole('button', { name: /^Loyer ou crédit, Novembre/ });
const order = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Ordre des charges' }).getByRole('button', { name });

for (const { screen, width } of [
  { screen: 'phone', width: 390 },
  { screen: 'wide screen', width: 800 },
])
  test.describe(`charges by category, ${screen}`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('each category has its total and folds', async ({ page }) => {
      await openScreen(page, '/table', SEED);
      const line = page.locator('li, tr').filter({ has: housing(page) });
      await expect(line).toContainText('2 postes');
      await expect(line).toContainText(/890\s€/);
      // Alone in its category: the category is written beside the day.
      await expect(page.getByText('Assurances · le 15')).toBeVisible();
      await expectNoAxeViolation(page);
      await expectTargetsBigEnough(page);
      await expectNoSidewaysScroll(page);

      await expect(housing(page)).toHaveAttribute('aria-expanded', 'true');
      await housing(page).click();
      await expect(housing(page)).toHaveAttribute('aria-expanded', 'false');
      await expect(rent(page)).toHaveCount(0);
      await expect(line).toContainText(/890\s€/);
      await expectNoAxeViolation(page);
      // Still folded after a visit to another screen.
      await page.getByRole('button', { name: 'Accueil' }).click();
      await page.getByRole('button', { name: 'Tableau' }).click();
      await expect(housing(page)).toHaveAttribute('aria-expanded', 'false');
      await housing(page).click();
      await expect(rent(page)).toBeVisible();
    });

    test('"Par date" lists the charges by day, and is remembered', async ({ page }) => {
      await openScreen(page, '/table', SEED);
      await expect(order(page, 'Par catégorie')).toHaveAttribute('aria-pressed', 'true');
      await order(page, 'Par date').click();
      await expect(housing(page)).toHaveCount(0);
      const days = page.locator('.sub').filter({ hasText: /^le \d+$/ });
      await expect(days).toHaveText(['le 5', 'le 10', 'le 12', 'le 15', 'le 20', 'le 28']);
      await page.reload();
      await expect(order(page, 'Par date')).toHaveAttribute('aria-pressed', 'true');
      await expect(housing(page)).toHaveCount(0);
    });

    test('nothing to choose when every charge is alone in its category', async ({ page }) => {
      await openScreen(page, '/table');
      await expect(rent(page)).toBeVisible();
      await expect(page.getByRole('group', { name: 'Ordre des charges' })).toHaveCount(0);
      await expect(page.getByText('Logement · le 5')).toBeVisible();
    });
  });
