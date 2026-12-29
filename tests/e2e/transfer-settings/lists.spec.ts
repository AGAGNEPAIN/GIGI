import { expect, test } from '@playwright/test';
import { open, screen, stored } from './helpers';

const sheet = (page: import('@playwright/test').Page) => page.locator('dialog[open]');

test.describe('incomes', () => {
  test('the list shows this month’s total, recurring incomes and upcoming one-offs', async ({
    page,
  }) => {
    await open(page, '/settings/incomes');
    await expect(page.getByText('Revenus prévus ce mois')).toBeVisible();
    await expect(page.getByTestId('month-total')).toContainText('2 400 €');
    await expect(page.getByText('Dont 0 € ponctuels')).toBeVisible();
    const salary = page.getByRole('button', { name: /Salaire/ });
    await expect(salary).toContainText('Chaque mois, le 28');
    await expect(salary).toContainText('2 400 €');
    await expect(page.getByRole('button', { name: /Prime annuelle/ })).toContainText(
      'Chaque année, en décembre',
    );
    await expect(page.getByRole('button', { name: /Prime annuelle/ })).toContainText('600 €');
    await expect(page.getByText('Ponctuels à venir')).toBeVisible();
    await expect(page.getByRole('button', { name: /Vente d'un vélo/ })).toContainText('Le 5 déc.');
    await expect(page.getByRole('button', { name: /Vente d'un vélo/ })).toContainText('150 €');
  });

  test('in December the one-off counts in this month’s total', async ({ page }) => {
    await open(page, '/settings/incomes', { today: '2026-12-01' });
    await expect(page.getByTestId('month-total')).toContainText('3 150 €');
    await expect(page.getByText('Dont 150 € ponctuels')).toBeVisible();
  });

  test('a new income is added with its type, amount, day and periodicity', async ({ page }) => {
    await open(page, '/settings/incomes');
    await page.getByRole('button', { name: 'Ajouter un revenu' }).click();
    await expect(page.getByRole('heading', { name: 'Nouveau revenu' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await page.getByLabel('Libellé').fill('Allocations');
    await page.getByLabel('Montant').fill('125,50');
    await page.getByRole('button', { name: 'Périodicité' }).click();
    await sheet(page).getByRole('button', { name: 'Trimestrielle' }).click();
    await page.getByRole('button', { name: /Jour d’arrivée/ }).click();
    await sheet(page).getByRole('button', { name: '10', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(screen(page, 'Incomes')).toBeVisible();
    await expect(page.getByRole('button', { name: /Allocations/ })).toContainText(
      'Chaque trimestre, le 10',
    );
    await expect(page.getByRole('button', { name: /Allocations/ })).toContainText('125,50 €');
    const incomes = (await stored(page, 'budget')).data.incomes;
    const added = incomes.find((i: { id: string }) => i.id === 'allocations');
    expect(added).toMatchObject({
      type: 'base',
      periodicity: 'quarterly',
      dayOfMonth: 10,
      versions: [{ amount: 12550 }],
    });
  });

  test('"Exceptionnel" makes a one-off income dated by one day, with no end and no arrival day', async ({
    page,
  }) => {
    await open(page, '/settings/incomes/new');
    await page.getByRole('button', { name: 'Exceptionnel' }).click();
    await expect(page.getByRole('button', { name: /Jour d’arrivée/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Fin/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Date/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Périodicité/ })).toContainText('Ponctuelle');
    await page.getByLabel('Libellé').fill('Remboursement mutuelle');
    await page.getByLabel('Montant').fill('80');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('button', { name: /Remboursement mutuelle/ })).toBeVisible();
    const added = (await stored(page, 'budget')).data.incomes.at(-1);
    expect(added).toMatchObject({ type: 'one-off', periodicity: 'one-off' });
    expect(added.dayOfMonth).toBeUndefined();
  });

  test('an amount far from the previous months is flagged discreetly and does not block saving', async ({
    page,
  }) => {
    await open(page, '/settings/incomes/salary');
    await expect(
      page.getByText(
        'Un montant très éloigné des mois précédents sera signalé pour éviter une faute de frappe.',
      ),
    ).toBeVisible();
    await expect(page.getByTestId('amount-alert')).toHaveCount(0);
    await page.getByLabel('Montant').fill('24000');
    const alert = page.getByTestId('amount-alert');
    await expect(alert).toContainText('bien plus élevé que d’habitude (médiane : 2 400 €)');
    await expect(alert).toHaveAttribute('data-direction', 'high');
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
    await page.getByLabel('Montant').fill('240');
    await expect(alert).toHaveAttribute('data-direction', 'low');
    await page.getByLabel('Montant').fill('2500');
    await expect(alert).toHaveCount(0);
    await page.getByLabel('Montant').fill('24000');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(screen(page, 'Incomes')).toBeVisible();
    const salary = (await stored(page, 'budget')).data.incomes.find(
      (i: { id: string }) => i.id === 'salary',
    );
    expect(salary.versions.at(-1)).toEqual({ effectiveFrom: '2026-11-01', amount: 2400000 });
  });

  test('editing the amount keeps the earlier amounts in the history', async ({ page }) => {
    await open(page, '/settings/incomes/salary');
    await expect(page.getByText('Historique des montants')).toBeVisible();
    await expect(page.getByText('depuis janv. 2025')).toBeVisible();
    await expect(page.getByText('de janv. 2024 à déc. 2024')).toBeVisible();
    await page.getByLabel('Montant').fill('2450');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('button', { name: /Salaire/ })).toContainText('2 450 €');
    await page.getByRole('button', { name: /Salaire/ }).click();
    await expect(page.getByText('depuis nov. 2026')).toBeVisible();
    await expect(page.getByText('de janv. 2025 à oct. 2026')).toBeVisible();
    await expect(page.getByText('de janv. 2024 à déc. 2024')).toBeVisible();
  });

  test('"Annuler" leaves without saving; an unknown income goes back to the list; delete asks first', async ({
    page,
  }) => {
    await open(page, '/settings/incomes/salary');
    await page.getByLabel('Libellé').fill('Autre');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page).toHaveURL(/#\/settings\/incomes$/);
    await expect(page.getByRole('button', { name: /Salaire/ })).toBeVisible();
    await open(page, '/settings/incomes/nope');
    await expect(page).toHaveURL(/#\/settings\/incomes$/);
    await page.getByRole('button', { name: /Prime annuelle/ }).click();
    await page.getByRole('button', { name: 'Supprimer ce revenu' }).click();
    await expect(sheet(page).getByRole('heading', { name: 'Supprimer ce revenu ?' })).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Annuler' }).click();
    expect((await stored(page, 'budget')).data.incomes).toHaveLength(3);
    await page.getByRole('button', { name: 'Supprimer ce revenu' }).click();
    await sheet(page).getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(screen(page, 'Incomes')).toBeVisible();
    await expect(page.getByRole('button', { name: /Prime annuelle/ })).toHaveCount(0);
    expect((await stored(page, 'budget')).data.incomes).toHaveLength(2);
  });

  test('an end date before the start is refused with a message', async ({ page }) => {
    await open(page, '/settings/incomes/new');
    await page.getByLabel('Libellé').fill('Contrat');
    await page.getByLabel('Montant').fill('100');
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
    await page.getByRole('button', { name: /^Fin/ }).click();
    await sheet(page).getByRole('button', { name: '2', exact: true }).click(); // 2 Nov 2026, the start is 28 Nov 2026
    await expect(page.getByRole('alert')).toContainText('La date de fin doit être après le début.');
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await page.getByRole('button', { name: /^Fin/ }).click();
    await sheet(page).getByRole('button', { name: 'Sans fin' }).click();
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
  });
});
