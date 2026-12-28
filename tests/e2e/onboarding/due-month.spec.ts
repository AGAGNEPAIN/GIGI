import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'fr-FR' });

const open = (page: Page, seed: string, path: string, extra = '') =>
  page.goto(`/?seed=${seed}&today=2026-11-28${extra}#${path}`);

async function stored<T>(page: Page, key: string): Promise<T | undefined> {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(`gigi:data:${k}`);
    return raw === null ? undefined : JSON.parse(raw);
  }, key);
}

test.describe('due month of a periodic entry', () => {
  test('is asked for a non-monthly charge and required to save', async ({ page }) => {
    await open(page, 'none', '/onboarding/fixed-charges');
    await page.getByRole('checkbox', { name: 'Assurance habitation' }).check();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Montant').fill('1200');
    // Monthly: no month is asked.
    await expect(dlg.getByRole('button', { name: /^Mois de la prochaine échéance/ })).toHaveCount(
      0,
    );
    await dlg.getByRole('button', { name: 'Annuel' }).click();
    await expect(dlg.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await dlg.getByRole('button', { name: /^Mois de la prochaine échéance/ }).click();
    await page.getByRole('dialog').last().getByRole('button', { name: 'Mars' }).click();
    await expect(dlg.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
    await dlg.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('1 200 € · le 1er · annuel')).toBeVisible();
    // Editing the charge again shows the chosen month.
    await page.getByRole('button', { name: /^Assurance habitation/ }).click();
    await expect(
      page
        .getByRole('dialog')
        .getByRole('button', { name: /^Mois de la prochaine échéance.*Mars/ }),
    ).toBeVisible();
  });

  test('places the first occurrence at the chosen month in the saved budget', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/fixed-charges', '&storage=local');
    await page.getByRole('button', { name: /^\+ Ajouter un autre poste/ }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Libellé').fill('Assurance moto');
    await dlg.getByLabel('Montant').fill('600');
    await dlg.getByRole('button', { name: 'Annuel' }).click();
    await dlg.getByRole('button', { name: /^Mois de la prochaine échéance/ }).click();
    await page.getByRole('dialog').last().getByRole('button', { name: 'Mars' }).click();
    await dlg.getByRole('button', { name: 'Enregistrer' }).click();
    await page.goto('/?storage=local&today=2026-11-28#/onboarding/review');
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    const saved = (await stored<{ data: { items: { label: string; start: string }[] } }>(
      page,
      'budget',
    ))!;
    expect(saved.data.items.find((i) => i.label === 'Assurance moto')!.start).toBe('2027-03-01');
  });
});

test.describe('currency lock', () => {
  test('is free before any amount, locked and explained after one', async ({ page }) => {
    // The language screen is an annex opened from the balance screen (the chip).
    await open(page, 'none', '/onboarding/balance', '&storage=local');
    await page.getByRole('button', { name: /^EUR · / }).click();
    const explanation = page.getByText(/La devise ne peut plus changer/);
    await expect(explanation).toHaveCount(0);
    await page.getByRole('button', { name: /^Devise/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dollar américain ($)' }).click();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/onboarding/balance'));
    await page.getByLabel('Solde du compte').fill('1500');
    await page.getByRole('button', { name: /^USD · / }).click();
    await expect(explanation).toBeVisible();
    await page.getByRole('button', { name: /^Devise/ }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});

test.describe('keyboard in the radio groups', () => {
  test('arrow keys move the selection in the lock choice (an annex)', async ({ page }) => {
    await open(page, 'none', '/onboarding/lock');
    const radios = page.getByRole('radiogroup').getByRole('radio');
    await expect(radios.nth(0)).toHaveAttribute('aria-checked', 'true');
    await radios.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(radios.nth(2)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(radios.nth(0)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(radios.nth(2)).toHaveAttribute('aria-checked', 'true');
  });
});
