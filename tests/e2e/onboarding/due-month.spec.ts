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

const next = (page: Page) => page.getByRole('button', { name: 'Continuer' });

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
    await page.goto('/?storage=local#/onboarding/review');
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
    await open(page, 'none', '/onboarding/language', '&storage=local');
    const explanation = page.getByText(/La devise ne peut plus changer/);
    await expect(explanation).toHaveCount(0);
    await page.getByRole('button', { name: /^Devise/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dollar américain ($)' }).click();
    await next(page).click();
    await page.getByRole('button', { name: 'Passer cette étape' }).click();
    await page.getByLabel('Solde du compte').fill('1500');
    await next(page).click();
    await page.goto('/?storage=local#/onboarding/language');
    await expect(explanation).toBeVisible();
    await page.getByRole('button', { name: /^Devise/ }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});

test.describe('keyboard in the radio groups', () => {
  test('arrow keys move the selection in the month start choice', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/month-start');
    const group = page.getByRole('radiogroup');
    const salary = group.getByRole('radio').nth(1);
    const first = group.getByRole('radio').nth(0);
    await expect(salary).toHaveAttribute('aria-checked', 'true');
    // Roving tabindex: only the checked radio is in the tab order.
    await expect(salary).toHaveAttribute('tabindex', '0');
    await expect(first).toHaveAttribute('tabindex', '-1');
    await salary.focus();
    await page.keyboard.press('ArrowUp');
    await expect(first).toHaveAttribute('aria-checked', 'true');
    await expect(first).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(salary).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(first).toHaveAttribute('aria-checked', 'true');
  });

  test('arrow keys move the selection in the lock choice', async ({ page }) => {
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
