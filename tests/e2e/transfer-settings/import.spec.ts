import { expect, test, type Page } from '@playwright/test';
import writeExcelFile from 'write-excel-file/node';
import { CSV_SIMPLE, open, screen, stored } from './helpers';

async function pick(
  page: Page,
  button: string | RegExp,
  file: { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(file);
}
const csv = (text: string, name = 'budget.csv') => ({
  name,
  mimeType: 'text/csv',
  buffer: Buffer.from(text, 'utf8'),
});

test.describe('import: from file to the remaining steps', () => {
  test('a CSV goes through the four screens and waits in the onboarding draft (no budget yet)', async ({
    page,
  }) => {
    await open(page, '/import/file', { seed: 'none' });
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    await pick(page, 'Choisir un fichier', csv(CSV_SIMPLE));
    await expect(page.locator('.name', { hasText: 'budget.csv' })).toBeVisible();
    await expect(page.getByText('3 lignes · 3 colonnes détectées')).toBeVisible();
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(screen(page, 'ImportColumns')).toBeVisible();
    await expect(page.getByRole('button', { name: /Libellé : Colonne A/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Montant : Colonne B/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Mois : Colonne C/ })).toBeVisible();
    await expect(
      page.getByText('Reconnu automatiquement d’après les en-têtes. Corrigez si besoin.'),
    ).toBeVisible();
    await expect(page.getByText('Électricité')).toBeVisible();
    await expect(page.getByText('Nov. 2026').first()).toBeVisible();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();

    await expect(screen(page, 'ImportAnomalies')).toBeVisible();
    await expect(page.getByTestId('detected-count')).toHaveText('3');
    await expect(page.getByTestId('anomaly-count')).toHaveText('0');
    await page.getByRole('button', { name: 'Importer les 3 postes' }).click();

    await expect(screen(page, 'ImportDone')).toBeVisible();
    await expect(page.getByText('3 postes ajoutés. Complétons le reste.')).toBeVisible();
    await expect(page.getByText('Postes importés (3)')).toBeVisible();
    await expect(page.getByText('À renseigner')).toHaveCount(3);
    const draft = await stored(page, 'draft');
    expect(draft.step).toBe('import');
    expect(draft.state.items.map((p: { label: string }) => p.label)).toEqual([
      'Loyer',
      'Électricité',
      'Internet',
    ]);
    expect(draft.state.needsDay).toHaveLength(3);
    await page.getByRole('button', { name: 'Continuer la configuration' }).click();
    await expect(page).toHaveURL(/#\/onboarding\/balance$/);
  });

  test('nothing is sent anywhere during the import', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      const url = new URL(r.url());
      if (!['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol.startsWith('http'))
        external.push(r.url());
    });
    await open(page, '/import/file', { seed: 'none' });
    await pick(page, 'Choisir un fichier', csv(CSV_SIMPLE));
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    await page
      .getByRole('button', { name: /Importer/ })
      .first()
      .click();
    await expect(screen(page, 'ImportDone')).toBeVisible();
    expect(external).toEqual([]);
    await open(page, '/import/file', { seed: 'none' });
    await expect(page.getByText('rien n’est envoyé')).toBeVisible();
  });

  test('anomalies of the sample file: three of them, the worst first, and what they say', async ({
    page,
  }) => {
    await open(page, '/import/anomalies?demo=sample', { seed: 'none' });
    await expect(page.getByTestId('detected-count')).toHaveText('11');
    await expect(page.getByTestId('anomaly-count')).toHaveText('3');
    const items = page.locator('li[data-kind]');
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText('Assurance habitation · 1 200 €');
    await expect(items.nth(0)).toContainText('Montant annuel dans un poste mensuel ?');
    await expect(items.nth(0)).toContainText('Valeur haute');
    await expect(items.nth(1)).toContainText('Présent deux fois (même montant)');
    await expect(items.nth(1)).toContainText('Doublon');
    await expect(items.nth(2)).toContainText('Total du fichier : 2 480 €');
    await expect(items.nth(2)).toContainText('La somme des lignes est de 2 360 €');
    await expect(items.nth(2)).toContainText('Total différent');
    await expect(
      page.getByText('Ces points ne bloquent rien : vous pourrez tout corriger après l’import.'),
    ).toBeVisible();
  });

  test('negative amounts, invalid rows and a missing label are reported', async ({ page }) => {
    await open(page, '/import/file', { seed: 'none' });
    const text =
      'Libellé,Montant\nLoyer,800\nRemboursement,-50\nEau,abc\n,12\nGaz,40\nAssurance,35\n';
    await pick(page, 'Choisir un fichier', csv(text));
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    await expect(page.locator('li[data-kind]')).toHaveCount(4);
    const kinds = await page
      .locator('li[data-kind]')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.kind));
    expect(kinds).toEqual(['high-value', 'negative-amount', 'invalid-amount', 'missing-label']);
    await expect(page.locator('li[data-kind="invalid-amount"]')).toContainText('ligne 4');
    await expect(page.locator('li[data-kind="missing-label"]')).toContainText('Ligne 5');
    await expect(page.locator('li[data-kind="negative-amount"]')).toContainText(
      'Remboursement · − 50 €',
    );
  });

  test('the mapping can be corrected, and cannot use one column twice', async ({ page }) => {
    await open(page, '/import/columns?demo=sample', { seed: 'none' });
    await page.getByRole('button', { name: /Mois : Colonne C/ }).click();
    await page.getByRole('button', { name: /Aucune/ }).click();
    await expect(page.getByRole('button', { name: /Mois : Aucune/ })).toBeVisible();
    await page.getByRole('button', { name: /Libellé : Colonne A/ }).click();
    await page
      .locator('dialog[open]')
      .getByRole('button', { name: /Colonne B/ })
      .click();
    await expect(page.getByRole('button', { name: 'Analyser le fichier' })).toBeDisabled();
    await page.getByRole('button', { name: /Libellé : Colonne B/ }).click();
    await page
      .locator('dialog[open]')
      .getByRole('button', { name: /Colonne A/ })
      .click();
    await page.getByRole('button', { name: /Montant : Colonne B/ }).click();
    await page
      .locator('dialog[open]')
      .getByRole('button', { name: /Colonne B/ })
      .click();
    await expect(page.getByRole('button', { name: 'Analyser le fichier' })).toBeEnabled();
  });

  test('a file without a header row: the first row is data, columns are guessed from the content', async ({
    page,
  }) => {
    await open(page, '/import/file', { seed: 'none' });
    await pick(
      page,
      'Choisir un fichier',
      csv('Loyer,800,2026-11\nEau,30,2026-11\nGaz,40,2026-11\n'),
    );
    await expect(page.getByRole('button', { name: /Première ligne/ })).toContainText('Données');
    await expect(page.getByText('3 lignes · 3 colonnes détectées')).toBeVisible();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(
      page.getByText('Reconnu d’après le contenu des colonnes. Corrigez si besoin.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    await expect(page.getByTestId('detected-count')).toHaveText('3');
  });

  test('"first row = headers" can be switched, which re-reads the file', async ({ page }) => {
    await open(page, '/import/file?demo=sample', { seed: 'none' });
    await expect(page.getByRole('button', { name: /Première ligne/ })).toContainText('En-têtes');
    await page.getByRole('button', { name: /Première ligne/ }).click();
    await page
      .locator('dialog[open]')
      .getByRole('button', { name: /Données/ })
      .click();
    await expect(page.getByRole('button', { name: /Première ligne/ })).toContainText('Données');
    await expect(page.getByText('49 lignes · 3 colonnes détectées')).toBeVisible();
  });

  test('an Excel file with several sheets: the sheet can be chosen', async ({ page }) => {
    const buffer = await writeExcelFile([
      { sheet: 'Notes', data: [[{ value: 'Rien ici' }]] },
      {
        sheet: 'Budget 2026',
        data: [
          [{ value: 'Libellé' }, { value: 'Montant' }, { value: 'Mois' }],
          [
            { value: 'Loyer' },
            { value: 800 },
            { value: new Date(Date.UTC(2026, 10, 1)), format: 'mm/dd/yyyy' },
          ],
          [
            { value: 'Eau' },
            { value: 30 },
            { value: new Date(Date.UTC(2026, 10, 1)), format: 'mm/dd/yyyy' },
          ],
        ],
      },
    ] as never).toBuffer();
    await open(page, '/import/file', { seed: 'none' });
    await pick(page, 'Choisir un fichier', {
      name: 'budget-2026.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(buffer),
    });
    await expect(page.getByText('budget-2026.xlsx')).toBeVisible();
    await expect(page.getByRole('button', { name: /Feuille à importer/ })).toContainText('Notes');
    await page.getByRole('button', { name: /Feuille à importer/ }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Budget 2026' }).click();
    await expect(page.getByRole('button', { name: /Feuille à importer/ })).toContainText(
      'Budget 2026',
    );
    await expect(page.getByText('2 lignes · 3 colonnes détectées')).toBeVisible();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByText('Nov. 2026').first()).toBeVisible();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    await expect(page.getByTestId('detected-count')).toHaveText('2');
  });

  test('an unreadable or empty file is refused with a message and nothing changes', async ({
    page,
  }) => {
    await open(page, '/import/file', { seed: 'none' });
    await pick(page, 'Choisir un fichier', {
      name: 'broken.xlsx',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('not a spreadsheet'),
    });
    await expect(page.getByRole('alert')).toContainText('n’a pas pu être lu');
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    await pick(page, 'Choisir un fichier', csv('\n\n', 'empty.csv'));
    await expect(page.getByRole('alert')).toContainText('ne contient aucune ligne');
  });

  test('with a budget, importing adds the items to it, once, and keeps the rest', async ({
    page,
  }) => {
    await open(page, '/import/anomalies?demo=sample', { seed: 'fiction' });
    const before = await stored(page, 'budget');
    await page.getByRole('button', { name: 'Importer les 11 postes' }).click();
    await expect(screen(page, 'ImportDone')).toBeVisible();
    await expect(page.locator('li[data-step="balance"]')).toContainText('Fait');
    await page.getByRole('button', { name: 'Retour' }).click();
    await page.getByRole('button', { name: 'Importer les 11 postes' }).click();
    await expect(screen(page, 'ImportDone')).toBeVisible();
    const after = await stored(page, 'budget');
    expect(after.data.items).toHaveLength(before.data.items.length + 11);
    expect(after.data.items.slice(0, before.data.items.length)).toEqual(before.data.items);
    expect(after.data.items.at(-1).category).toBe('imported');
    expect(await stored(page, 'draft')).toBeUndefined();
  });

  test('"Corriger les anomalies d’abord" opens the flagged item with a budget, the charges step without one', async ({
    page,
  }) => {
    await open(page, '/import/anomalies?demo=sample', { seed: 'fiction' });
    await page.getByRole('button', { name: 'Corriger les anomalies d’abord' }).click();
    await expect(page).toHaveURL(/#\/items\/imported-\d+$/);
    await page.evaluate(() => localStorage.clear());
    await open(page, '/import/anomalies?demo=sample', { seed: 'none' });
    await page.getByRole('button', { name: 'Corriger les anomalies d’abord' }).click();
    await expect(page).toHaveURL(/#\/onboarding\/fixed-charges$/);
    // The import writes `state.items`; once onboarding has read the draft it rewrites it as `state.charges`.
    await expect
      .poll(async () => {
        const draft = await stored(page, 'draft');
        return (draft?.state.items ?? draft?.state.charges ?? []).length;
      })
      .toBe(11);
  });

  test('reaching a later screen without a file goes back to the file screen', async ({ page }) => {
    await open(page, '/import/anomalies', { seed: 'none' });
    await expect(page).toHaveURL(/#\/import\/file$/);
    await open(page, '/import/columns', { seed: 'none' });
    await expect(page).toHaveURL(/#\/import\/file$/);
  });

  test('"Retour" goes back one step at a time', async ({ page }) => {
    await open(page, '/import/done?demo=sample', { seed: 'none' });
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page).toHaveURL(/#\/import\/anomalies/);
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page).toHaveURL(/#\/import\/columns/);
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page).toHaveURL(/#\/import\/file/);
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page).toHaveURL(/#\/start$/);
  });
});
