import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { livingNow } from '../../src/engine';
import {
  buildBudget,
  initialState,
  upsertCharge,
  upsertIncome,
  type OnboardingState,
} from '../../src/ui/screens/onboarding/onboarding-state';
import { expectNoAxeViolation, screenText } from './items-table-closing/helpers';

// The phone is French; the first screens propose its language, currency and number format.
test.use({ locale: 'fr-FR' });

const TODAY = '2026-11-28';
const START = `/?seed=none&today=${TODAY}&storage=local`;
const screenOf = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const next = (page: Page) => page.getByRole('button', { name: 'Continuer' });

/** The brief's data set (section 6), as the onboarding answers, to ask the engine what the app must show. */
function briefAnswers(): OnboardingState {
  let s = { ...initialState('fr-FR'), balance: 120000, monthStart: { mode: 'salary', day: 28 } };
  s = upsertIncome(s as OnboardingState, {
    id: 'salary',
    label: 'Salaire',
    amount: 240000,
    day: 28,
    periodicity: 'monthly',
    type: 'base',
  }) as typeof s;
  const fixed: [string, string, string, string, number, number][] = [
    ['rent', 'Loyer ou crédit', 'Logement', 'rent', 800, 5],
    ['power', 'Électricité', 'Énergie', 'power', 90, 10],
    ['internet', 'Internet', 'Télécom', 'internet', 30, 12],
    ['car', 'Assurance auto', 'Assurances', 'carInsurance', 40, 15],
    ['subs', 'Abonnements', 'Abonnements', 'subscriptions', 25, 20],
  ];
  let out = s as OnboardingState;
  for (const [id, label, category, templateId, euros, day] of fixed)
    out = upsertCharge(out, {
      id,
      templateId,
      label,
      category,
      amount: euros * 100,
      day,
      periodicity: 'monthly',
    });
  return out;
}

async function addCharge(page: Page, label: string, amount: number, day: number) {
  await page.getByRole('checkbox', { name: label }).check();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant').fill(String(amount));
  await dialog.getByRole('button', { name: String(day), exact: true }).click();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

/** The whole onboarding, through the interface, with the brief's data. */
async function onboard(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Commencer de zéro/ }).click();
  await page.getByRole('button', { name: 'Configurer mon budget' }).click();
  await page.getByLabel('Solde du compte').fill('1200');
  await next(page).click();

  await page.getByRole('button', { name: '+ Ajouter un revenu' }).click();
  const income = page.getByRole('dialog');
  await income.getByLabel('Montant').fill('2400');
  await income.getByRole('button', { name: '28', exact: true }).click();
  await income.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('2 400 € · le 28')).toBeVisible();
  // The month starts on the salary day, as proposed (the switch is on).
  await next(page).click();

  await addCharge(page, 'Loyer ou crédit', 800, 5);
  await addCharge(page, 'Électricité', 90, 10);
  await addCharge(page, 'Internet', 30, 12);
  await addCharge(page, 'Assurance auto', 40, 15);
  await addCharge(page, 'Abonnements', 25, 20);
  await expect(page.locator('.total').first()).toContainText('985 €');
  await next(page).click();

  await expect(screenOf(page, 'OnboardingReview')).toBeVisible();
  await page.getByRole('button', { name: 'Voir mon budget' }).click();
  await expect(page).toHaveURL(/#\/home$/);
}

test('first use, backup, deletion, restore and offline reload', async ({ page, context }) => {
  test.setTimeout(120_000);
  // The whole journey stays on the app's own origin: no request goes out.
  const foreign: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:', 'about:'].includes(u.protocol) && u.hostname !== 'localhost')
      foreign.push(r.url());
  });
  await page.goto(START);
  await expect(page).toHaveURL(/#\/signin$/);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expectNoAxeViolation(page);

  await page.getByRole('button', { name: 'Continuer sans compte' }).click();
  await onboard(page);
  const home = screenOf(page, 'Home');
  await expect(home).toBeVisible();
  await expectNoAxeViolation(page);
  const homeBefore = await screenText(page);
  // The figures the engine computes for the brief's data, balance of 1 200 € entered on 28 Nov.
  const now = livingNow(buildBudget(briefAnswers(), TODAY), TODAY)!;
  // The balance already holds the salary of the day: 1 200 € less 985 € of charges before the one of 28 Dec.
  expect(now).toMatchObject({ until: '2026-12-27', left: 21500 });
  await expect(home).toContainText('Il vous reste');
  await expect(home).toContainText(/215\s€/);
  await expect(home).toContainText('pour vivre jusqu’au salaire du 28 déc.');
  await expect(home).toContainText('Solde du 28 nov.');
  await expect(home.getByTestId('usual-month')).toContainText(/1\s415\s€\s*par mois/);
  await expect(home).not.toContainText('Mois à risque');

  await page.getByRole('button', { name: 'Tableau' }).click();
  await expect(screenOf(page, 'Table')).toBeVisible();
  await expectNoAxeViolation(page);
  const tableBefore = await screenText(page);

  // Back up from the settings.
  await page.getByRole('button', { name: 'Réglages' }).click();
  await expect(screenOf(page, 'Settings')).toBeVisible();
  await expectNoAxeViolation(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`gigi-sauvegarde-${TODAY}.json`);
  const backupPath = test.info().outputPath('backup.json');
  await file.saveAs(backupPath);
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  expect(backup.data.items).toHaveLength(5);
  expect(backup.data.incomes).toHaveLength(1);

  // Delete everything: back to the start, nothing left.
  await page.getByRole('button', { name: 'Supprimer toutes mes données' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tout supprimer' }).click();
  await expect(page).toHaveURL(/#\/signin$/);
  expect(await page.evaluate(() => localStorage.getItem('gigi:data:budget'))).toBeNull();
  await page.reload();
  await expect(page).toHaveURL(/#\/signin$/);
  await expect(screenOf(page, 'SignIn')).toBeVisible();
  await expectNoAxeViolation(page);

  // Restore from the file that was downloaded.
  await page.getByRole('button', { name: 'Continuer sans compte' }).click();
  await page.getByRole('button', { name: /Restaurer/ }).click();
  await expect(screenOf(page, 'RestoreFile')).toBeVisible();
  await expectNoAxeViolation(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choisir un fichier' }).click();
  await (await chooser).setFiles(backupPath);
  await expect(screenOf(page, 'RestoreFile')).toHaveAttribute('data-state', 'valid');
  await page.getByRole('button', { name: 'Restaurer mes données' }).click();
  await expect(page).toHaveURL(/#\/home$/);
  await expect(screenOf(page, 'Home')).toBeVisible();
  expect(await screenText(page)).toBe(homeBefore);
  await page.getByRole('button', { name: 'Tableau' }).click();
  await expect(screenOf(page, 'Table')).toBeVisible();
  expect(await screenText(page)).toBe(tableBefore);

  // Offline, one more reload: the same figures.
  await context.setOffline(true);
  await page.reload();
  await expect(screenOf(page, 'Table')).toBeVisible();
  expect(await screenText(page)).toBe(tableBefore);
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(screenOf(page, 'Home')).toBeVisible();
  expect(await screenText(page)).toBe(homeBefore);
  await expectNoAxeViolation(page);
  expect(foreign).toEqual([]);
});
