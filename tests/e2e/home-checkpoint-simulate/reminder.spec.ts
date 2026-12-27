import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** The in-app monthly reminder on the home screen (a PWA cannot schedule notifications). */
const TEXT = 'C’est le moment de mettre à jour votre solde.';
// fiction-reminder: fiction data, reminder day 20, last balance 15 Nov, today 28 Nov.
const SEED = 'fiction-reminder';

const open = async (page: Page, today: string, extra = '') => {
  await page.goto('about:blank');
  await page.goto(`/?seed=${SEED}&today=${today}${extra}#/home`);
  await expect(page.locator('[data-screen="Home"]')).toBeVisible();
};
const home = (page: Page) => page.locator('[data-screen="Home"]');
const banner = (page: Page) => home(page).getByText(TEXT);

test.describe('home reminder banner', () => {
  test('shows from the reminder day, with an action to the balance screen', async ({ page }) => {
    await open(page, '2026-11-28');
    await expect(banner(page)).toBeVisible();
    await expect(home(page)).toHaveAttribute('data-state', /reminder/);
    await home(page).getByRole('button', { name: 'Mettre à jour', exact: true }).click();
    await expect(page.locator('[data-screen="Checkpoint"]')).toBeVisible();
  });

  test('respects the today hook: the day before the reminder day shows nothing', async ({
    page,
  }) => {
    await open(page, '2026-11-19');
    await expect(banner(page)).toHaveCount(0);
    await open(page, '2026-11-20');
    await expect(banner(page)).toBeVisible();
  });

  test('replaces the stale-balance banner, the backup banner stays', async ({ page }) => {
    await page.goto('about:blank');
    await page.goto('/?seed=fiction-reminder-backup&today=2026-12-26#/home');
    await expect(home(page)).toContainText(TEXT);
    await expect(home(page)).not.toContainText('prévisions s’éloignent');
    await expect(home(page)).toContainText('Dernière sauvegarde');
    await expect(
      home(page).getByRole('button', { name: 'Mettre à jour', exact: true }),
    ).toHaveCount(1);
  });

  test('disappears once a balance is saved on that day, and comes back next month', async ({
    page,
  }) => {
    await open(page, '2026-11-28', '&storage=local');
    await expect(banner(page)).toBeVisible();
    await home(page).getByRole('button', { name: 'Mettre à jour', exact: true }).click();
    for (const k of '3011') await page.getByRole('button', { name: k, exact: true }).click();
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.locator('[data-screen="CheckpointSaved"]')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mes prévisions' }).click();
    await expect(home(page)).toContainText('d’après votre solde du 28 nov.');
    await expect(banner(page)).toHaveCount(0);
    await page.reload();
    await expect(home(page)).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
    // Next month, on the reminder day: the balance of November no longer counts.
    await page.goto('about:blank');
    await page.goto('/?seed=fiction-reminder&today=2026-12-20&storage=local#/home');
    await expect(home(page)).toBeVisible();
    await expect(home(page)).toContainText('d’après votre solde du 28 nov.');
    await expect(banner(page)).toBeVisible();
    await page.goto('about:blank');
    await page.goto('/?seed=fiction-reminder&today=2026-12-19&storage=local#/home');
    await expect(banner(page)).toHaveCount(0);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`no axe violation (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, '2026-11-28');
      await expect(banner(page)).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }

  test('the action is at least 44 px high and nothing overflows with the pseudo-locale', async ({
    page,
  }) => {
    await open(page, '2026-11-28', '&lang=xx');
    await expect(banner(page)).toBeVisible();
    const action = banner(page).locator('xpath=..').getByRole('button');
    const box = await action.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });
});
