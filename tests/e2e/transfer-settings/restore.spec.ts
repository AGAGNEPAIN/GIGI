import { expect, test, type Page } from '@playwright/test';
import { open, screen, stored } from './helpers';

async function pick(
  page: Page,
  name: string,
  content: string,
  button = 'Choisir un fichier',
): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button }).click();
  await (
    await chooser
  ).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content, 'utf8') });
}

test.describe('restore', () => {
  test('a valid backup shows its date, version and contents, then restores them and opens the home screen', async ({
    page,
  }) => {
    await open(page, '/restore?demo=valid', { seed: 'none' });
    await expect(page.getByText('gigi-sauvegarde-2026-11-20.json')).toBeVisible();
    await expect(page.getByText('Sauvegarde du 20 nov. 2026 · version 1')).toBeVisible();
    await expect(page.getByText('1 revenu · 7 postes')).toBeVisible();
    await expect(page.getByText('2 soldes')).toBeVisible();
    await expect(page.getByText('0 mois')).toBeVisible();
    await expect(
      page.getByText('Fichier valide et compatible avec cette version de GIGI.'),
    ).toBeVisible();
    await expect(screen(page, 'RestoreFile')).toHaveAttribute('data-state', 'valid');
    expect(await stored(page, 'budget')).toBeUndefined();
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const budget = await stored(page, 'budget');
    expect(budget.data.items).toHaveLength(7);
    expect(budget.data.incomes[0].label).toBe('Salaire');
  });

  test('a file picked from the device is read and restored', async ({ page }) => {
    await open(page, '/restore', { seed: 'none' });
    await expect(screen(page, 'RestoreFile')).toHaveAttribute('data-state', 'empty');
    await expect(page.getByRole('button', { name: 'Restaurer mes données' })).toBeDisabled();
    const exported = JSON.stringify({
      app: 'gigi',
      schemaVersion: 1,
      exportedOn: '2026-11-01',
      data: {
        budget: {
          currency: { code: 'EUR', exponent: 2 },
          startMonth: '2026-01',
          periodStartDay: 1,
          minBalance: 0,
          overdraft: 0,
          provisionEnabled: true,
        },
        items: [],
        incomes: [],
        checkpoints: [],
        closedMonths: [],
        events: [],
        actuals: [],
      },
    });
    await pick(page, 'ma-sauvegarde.json', exported);
    await expect(page.getByText('Sauvegarde du 1er nov. 2026 · version 1')).toBeVisible();
    await expect(page.getByText('0 revenu · 0 poste')).toBeVisible();
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect((await stored(page, 'budget')).data.budget.startMonth).toBe('2026-01');
  });

  test('a backup from a newer version is refused with the exact message, and nothing is changed', async ({
    page,
  }) => {
    await open(page, '/restore?demo=incompatible', { seed: 'fiction' });
    const before = await stored(page, 'budget');
    await expect(screen(page, 'RestoreFile')).toHaveAttribute('data-state', 'unchecked');
    await expect(page.getByText('Fichier valide et compatible')).toHaveCount(0);
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(screen(page, 'RestoreError')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Impossible de restaurer' })).toBeVisible();
    await expect(page.getByText('Le fichier n’a pas pu être lu.')).toBeVisible();
    await expect(page.getByText('gigi-sauvegarde-2027-02-02.json')).toBeVisible();
    await expect(page.getByText('Version 3 · créée avec une version plus récente')).toBeVisible();
    await expect(
      page.getByText(
        'Ce fichier vient d’une version plus récente de GIGI (version 3). Cette appli lit jusqu’à la version 1.',
      ),
    ).toBeVisible();
    await expect(
      page.getByText('Mettez GIGI à jour, puis réessayez. Aucune donnée n’a été modifiée.'),
    ).toBeVisible();
    expect(await stored(page, 'budget')).toEqual(before);
    expect(await stored(page, 'budget.prev')).toBeUndefined();
  });

  test('the error screen can be opened directly, and leads to a new file or back (settings when there is a budget)', async ({
    page,
  }) => {
    await open(page, '/restore?demo=incompatible-error', { seed: 'none' });
    await expect(screen(page, 'RestoreError')).toBeVisible();
    await page.getByRole('button', { name: 'Retour au début' }).click();
    await expect(page).toHaveURL(/#\/start$/);
    await open(page, '/restore?demo=incompatible-error', { seed: 'fiction' });
    await page.getByRole('button', { name: 'Retour au début' }).click();
    await expect(page).toHaveURL(/#\/settings$/);
  });

  test('"Choisir un autre fichier" returns to the file screen and offers the picker', async ({
    page,
  }) => {
    await open(page, '/restore?demo=incompatible-error', { seed: 'none' });
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choisir un autre fichier' }).click();
    const c = await chooser;
    await expect(screen(page, 'RestoreFile')).toBeVisible();
    await c.setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
    await expect(page.getByText('Ce n’est pas une sauvegarde GIGI')).toBeVisible();
  });

  test('a file that is not a GIGI backup, or not JSON, is refused', async ({ page }) => {
    await open(page, '/restore', { seed: 'none' });
    await pick(page, 'x.json', JSON.stringify({ hello: 'world' }));
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(screen(page, 'RestoreError')).toBeVisible();
    await expect(page.getByText('Ce fichier n’a pas été créé par GIGI.')).toBeVisible();
    await expect(
      page.getByText('Choisissez un autre fichier. Aucune donnée n’a été modifiée.'),
    ).toBeVisible();
    await pick(page, 'y.json', 'not json at all', 'Choisir un autre fichier');
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page.getByText('Ce fichier n’est pas une sauvegarde lisible.')).toBeVisible();
    expect(await stored(page, 'budget')).toBeUndefined();
  });

  test('restoring over an existing budget says so and keeps the previous budget aside', async ({
    page,
  }) => {
    await open(page, '/restore?demo=valid', { seed: 'transfer-settings' });
    await expect(
      page.getByText('Vos données actuelles seront remplacées. Une copie est conservée.'),
    ).toBeVisible();
    const before = await stored(page, 'budget');
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect(await stored(page, 'budget.prev')).toEqual(before);
    expect((await stored(page, 'budget')).data.incomes).toHaveLength(1);
  });

  test('a second restore keeps the original budget in the older slot', async ({ page }) => {
    await open(page, '/restore?demo=valid', { seed: 'transfer-settings' });
    const original = await stored(page, 'budget');
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const first = await stored(page, 'budget');
    await page.evaluate(() => (location.hash = '#/restore?demo=valid'));
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect(await stored(page, 'budget.prev')).toEqual(first);
    expect(await stored(page, 'budget.prev2')).toEqual(original);
  });

  test('"Retour" goes to the welcome screen without a budget and to the settings with one', async ({
    page,
  }) => {
    await open(page, '/restore', { seed: 'none' });
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page).toHaveURL(/#\/start$/);
    await open(page, '/restore', { seed: 'fiction' });
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page).toHaveURL(/#\/settings$/);
  });
});
