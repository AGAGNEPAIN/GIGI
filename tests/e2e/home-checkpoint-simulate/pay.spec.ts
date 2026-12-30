import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** A salary without a fixed day: said to have arrived on the home screen, asked about with a balance. */
test.use({ locale: 'fr-FR' });
const open = async (page: Page, seed: string, path = '/home') => {
  await page.goto('about:blank');
  await page.goto(`/?seed=${seed}#${path}`);
  await expect(page.locator('[data-screen]').first()).toBeVisible();
};
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
/** Same document: what was saved stays. */
const go = (page: Page, path: string) => page.evaluate((p) => (location.hash = p), path);
const accessible = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

test('the home screen asks whether the salary arrived, then starts the new month', async ({
  page,
}) => {
  await open(page, 'pay-open');
  const home = screen(page, 'Home');
  await expect(home).toContainText(/Il vous reste\s*340\s€/);
  await expect(home).toContainText('pour vivre jusqu’au salaire, au plus tard le 31 déc.');
  await expect(home).toContainText('Attendu entre le 27 déc. et le 31 déc.');
  await expect(home).toContainText('Décembre 2026');
  await expect(home).toContainText('3 paiements');
  await home.getByRole('button', { name: 'Il est arrivé' }).click();

  const sheet = page.getByRole('dialog', { name: 'Salaire : c’est arrivé' });
  await expect(sheet.getByLabel('Montant reçu')).toHaveValue(/2\s?400/);
  await expect(sheet.getByRole('checkbox')).toHaveCount(3);
  await accessible(page);
  await sheet.getByRole('button', { name: 'Confirmer' }).click();
  await expect(sheet).toBeHidden();
  await expect(home).toContainText(/1\s555\s€/);
  await expect(home).toContainText('au plus tard le 31 janv.');
  await expect(home).toContainText('Janvier 2027');
  // What just happened is not to come.
  await expect(home.getByRole('listitem').filter({ hasText: 'Loyer' })).toHaveCount(0);
  await expect(home.getByRole('button', { name: 'Il est arrivé' })).toHaveCount(0);
});

test('an item that has not left yet stays to be paid', async ({ page }) => {
  await open(page, 'pay-open');
  const home = screen(page, 'Home');
  // The row at the end of "À venir" opens the same sheet.
  await home.getByRole('button', { name: /Au salaire\s*Salaire/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Salaire : c’est arrivé' });
  await sheet.getByRole('checkbox', { name: /Loyer/ }).uncheck();
  await sheet.getByRole('button', { name: 'Confirmer' }).click();
  await expect(home).toContainText(/1\s555\s€/);
  await expect(home.getByRole('listitem').filter({ hasText: 'Loyer' })).toContainText('À payer');
});

test('the balance may already hold the salary when it is as recent', async ({ page }) => {
  await open(page, 'pay-open');
  await screen(page, 'Home').getByRole('button', { name: 'Il est arrivé' }).click();
  const sheet = page.getByRole('dialog', { name: 'Salaire : c’est arrivé' });
  await expect(sheet).not.toContainText('compte déjà');
  await sheet.getByRole('button', { name: 'Hier' }).click();
  await expect(sheet).toContainText(/Votre solde du 27 déc\. \(340\s€\) compte déjà ce salaire \?/);
  await sheet.getByRole('button', { name: 'Oui' }).click();
  await sheet.getByRole('button', { name: 'Confirmer' }).click();
  await expect(screen(page, 'Home')).toContainText(/Il vous reste\s*245\s€/);
});

test('a late salary is not counted, and the balance screen asks about it first', async ({
  page,
}) => {
  await open(page, 'pay-late');
  const home = screen(page, 'Home');
  await expect(home).toHaveAttribute('data-state', /pay-late/);
  await expect(home).toContainText('Salaire en retard de 2 jours');
  await expect(home).toContainText('en attendant le salaire');
  await expect(home).not.toContainText('par jour');
  await expect(home).toContainText('À venir, même sans salaire');
  await accessible(page);

  await home.getByRole('button', { name: 'Mettre à jour mon solde' }).click();
  for (const k of '1590') await page.getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('button', { name: 'Valider mon solde' }).click();
  const pending = screen(page, 'PendingOperations');
  await expect(pending.getByRole('heading', { level: 2 })).toHaveText(['Salaire', 'Il vous reste']);
  await expect(pending).toContainText('Attendu entre le 27 déc. et le 31 déc.');
  await pending.getByRole('button', { name: 'Oui' }).click();
  await expect(pending.getByRole('heading', { level: 2 })).toHaveCount(5);
  await expect(pending).toContainText('Payé avec le salaire');
  await accessible(page);
  await pending.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(screen(page, 'CheckpointSaved')).toContainText(/1\s495\s€/);
  await page.getByRole('button', { name: 'Voir mon accueil' }).click();
  await expect(home).not.toContainText('en retard');
});

test('the actions of the home screen come right after "À venir"', async ({ page }) => {
  await open(page, 'fiction');
  const top = async (text: string) =>
    (await screen(page, 'Home').getByText(text, { exact: true }).boundingBox())!.y;
  const update = await top('Mettre à jour mon solde');
  expect(update).toBeGreaterThan(await top('À venir'));
  expect(update).toBeLessThan(await top('Les mois suivants'));
});

test('the income form sets the range, and undoes an arrival', async ({ page }) => {
  await open(page, 'fiction', '/settings/incomes/salary');
  const form = screen(page, 'IncomeForm');
  await form.getByRole('button', { name: 'Ça varie' }).click();
  await form.getByRole('button', { name: /Au plus tard/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '31', exact: true }).click();
  await expect(form.getByRole('button', { name: /Au plus tôt/ })).toContainText('le 24');
  await accessible(page);
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(screen(page, 'Incomes')).toContainText('Chaque mois, entre le 24 et le 31');

  await go(page, '/home');
  await page.getByRole('button', { name: 'Il est arrivé' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByRole('button', { name: 'Il est arrivé' })).toHaveCount(0);
  await go(page, '/settings/incomes/salary');
  await page.getByRole('button', { name: /Annuler l’arrivée du 28 nov/ }).click();
  await go(page, '/home');
  await expect(page.getByRole('button', { name: 'Il est arrivé' })).toBeVisible();
});

test('an item can be paid with the salary, and the table says so', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await open(page, 'fiction', '/items/rent');
  const form = screen(page, 'ItemForm');
  await form.getByRole('button', { name: 'Avec le salaire' }).click();
  await expect(form.getByText('Jour du mois')).toHaveCount(0);
  await accessible(page);
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(screen(page, 'Table')).toContainText('avec le salaire');
  await open(page, 'pay-open', '/table');
  await expect(screen(page, 'Table')).toContainText('du 27 au 31');
});

test('the month can start when the salary arrives, on every screen', async ({ page }) => {
  await open(page, 'pay-open', '/settings');
  const setting = page.getByRole('button', { name: /Début du mois/ });
  await setting.click();
  const sheet = page.getByRole('dialog', { name: 'Début du mois' });
  await sheet.getByRole('button', { name: 'Avec mon salaire' }).click();
  await expect(sheet).toContainText('dure jusqu’à la veille du suivant');
  await accessible(page);
  await page.keyboard.press('Escape');
  await expect(setting).toContainText('À l’arrivée du salaire');

  await go(page, '/table');
  const span = page.getByTestId('month-span');
  await expect(page.getByTestId('month-list')).toContainText('Décembre 2026');
  await expect(span).toContainText('jusque vers le 30 déc.');

  await go(page, '/home');
  await page.getByRole('button', { name: 'Il est arrivé' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmer' }).click();
  await expect(screen(page, 'Home')).toContainText(/1\s555\s€/);
  await go(page, '/table');
  await expect(page.getByTestId('month-list')).toContainText('Janvier 2027');
  await expect(span).toContainText('A commencé le 28 déc. avec votre salaire');
  await expect(page.getByTestId('month-list')).toContainText('arrivé le 28 déc.');
  await expect(page.getByTestId('month-left')).toContainText(/1\s555\s€/);
  await accessible(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  const starts = page.getByRole('row', { name: /^Début du mois/ });
  await expect(starts.getByRole('cell').first()).toHaveText('28 déc.');
  await expect(starts.getByRole('cell').nth(1)).toContainText('vers le 31 janv.');
  await accessible(page);
});
