import { expect, test } from '@playwright/test';
import { open, screen, stored } from './helpers';

test.describe('review fixes', () => {
  test('importing into a budget puts the charges on the 1st and says so on the last screen', async ({
    page,
  }) => {
    await open(page, '/import/anomalies?demo=sample', { seed: 'fiction' });
    await expect(page.locator('li[data-kind="in-budget"]').first()).toContainText('Déjà présent');
    await page.getByRole('button', { name: 'Importer les 11 postes' }).click();
    await expect(screen(page, 'ImportDone')).toBeVisible();
    await expect(page.getByText('placées le 1er du mois')).toBeVisible();
    const items = (await stored(page, 'budget')).data.items.filter((p: { id: string }) =>
      p.id.startsWith('imported-'),
    );
    expect(items).toHaveLength(11);
    expect(items.every((p: { dayOfMonth: number }) => p.dayOfMonth === 1)).toBe(true);
    await page.getByRole('button', { name: 'Continuer la configuration' }).click();
    await expect(page).toHaveURL(/#\/table$/);
  });

  test('leaving the import forgets the file', async ({ page }) => {
    await open(page, '/import/columns?demo=sample');
    await expect(screen(page, 'ImportColumns')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/settings'));
    await expect(screen(page, 'Settings')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/import/file'));
    await expect(screen(page, 'ImportFile')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  });

  test('backups include everything: no note says otherwise', async ({ page }) => {
    await open(page, '/restore?demo=valid');
    await expect(page.getByText('Les deux dernières copies sont gardées')).toBeVisible();
    await expect(page.getByText('ne sont pas inclus')).toHaveCount(0);
    await open(page, '/settings');
    await expect(page.getByText('ne sont pas inclus')).toHaveCount(0);
  });
});
