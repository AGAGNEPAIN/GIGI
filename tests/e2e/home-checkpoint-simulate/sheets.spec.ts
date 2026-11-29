import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, path: string) => {
  await page.goto('about:blank');
  await page.goto(`/?seed=fiction#${path}`);
  await expect(page.locator('[data-screen]').first()).toBeVisible();
};

test.describe('sheets', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the date sheets and the delete confirmation have no accessibility violation (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, '/checkpoint');
      await page.getByRole('button', { name: 'Modifier' }).click();
      await expect(page.getByRole('dialog', { name: 'Date du solde' })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await open(page, '/simulate?amount=30000&date=2026-11-20');
      await page.getByRole('button', { name: /Date/ }).click();
      await expect(page.getByRole('dialog', { name: 'Date de la dépense' })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await open(page, '/checkpoint/saved');
      await page.getByRole('button', { name: 'Supprimer le solde du 15 octobre' }).click();
      await expect(page.getByRole('dialog', { name: 'Supprimer ce solde ?' })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }

  test('Escape closes the delete confirmation without deleting', async ({ page }) => {
    await open(page, '/checkpoint/saved');
    await page.getByRole('button', { name: 'Supprimer le solde du 15 octobre' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.locator('[data-screen="CheckpointSaved"]').getByRole('listitem')).toHaveCount(
      2,
    );
  });

  test('the sheets keep every touch target at 44 px', async ({ page }) => {
    await open(page, '/checkpoint/saved');
    await page.getByRole('button', { name: 'Supprimer le solde du 15 octobre' }).click();
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('dialog[open] button')]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.height < 43.5 || r.width < 43.5)
        .map((r) => `${r.width}x${r.height}`),
    );
    expect(small).toEqual([]);
  });
});
