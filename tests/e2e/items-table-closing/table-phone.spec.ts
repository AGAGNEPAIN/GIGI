import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  largeText,
  openScreen,
  screenText,
  type Scheme,
} from './helpers';

const months = (page: Page) => page.getByRole('group', { name: 'Mois affichés' });
const chip = (page: Page, name: string) => months(page).getByRole('button', { name, exact: true });
const list = (page: Page) => page.getByTestId('month-list');
const left = (page: Page) => page.getByTestId('month-left');
const heading = (page: Page) => list(page).getByRole('heading', { level: 2 });

for (const scheme of ['light', 'dark'] as Scheme[])
  test(`phone, ${scheme}: one month, its amounts and what is left`, async ({ page }) => {
    await openScreen(page, '/table', { scheme });
    await expect(page.locator('table')).toHaveCount(0);
    await expect(heading(page)).toHaveText('Novembre 2026');
    await expect(list(page)).toContainText('En cours');
    await expect(chip(page, 'Novembre 2026')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(page, 'Novembre 2026')).toBeInViewport({ ratio: 1 });
    // The name and its amount are on the same line.
    const row = page.getByRole('button', {
      name: /^Loyer ou crédit, Novembre 2026 : 800\s€, Réel, Logement$/,
    });
    await expect(row).toContainText('le 5');
    await expectNoAxeViolation(page);
    await expectTargetsBigEnough(page);
    await expectNoSidewaysScroll(page);
  });

test('the lines of the month add up to what is left', async ({ page }) => {
  await openScreen(page, '/table?from=2026-12');
  await expect(heading(page)).toHaveText('Décembre 2026');
  await expect(list(page)).toContainText('Prévu');
  const text = await screenText(page);
  expect(text).toMatch(/Charges\s+985 €/i);
  expect(text).toMatch(/Revenus\s+2 400 €/i);
  await expect(left(page)).toContainText(/1\s415\s€/);
  // A month to come has no opening balance; the current one does, and it counts.
  await expect(list(page)).not.toContainText('Solde au début du mois');
  await chip(page, 'Novembre 2026').click();
  await expect(list(page)).toContainText('Solde au début du mois');
});

test('another month: its chip, the address, and back to the current month', async ({ page }) => {
  await openScreen(page, '/table');
  await chip(page, 'Février 2027').click();
  await expect(heading(page)).toHaveText('Février 2027');
  await expect(page).toHaveURL(/#\/table\?from=2027-02$/);
  await expect(chip(page, 'Février 2027')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Février 2027')).toBeInViewport({ ratio: 1 });
  await expect(chip(page, 'Novembre 2026')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Mois en cours' }).click();
  await expect(heading(page)).toHaveText('Novembre 2026');
  await expect(page).toHaveURL(/#\/table$/);
  await expect(page.getByRole('button', { name: 'Mois en cours' })).toHaveCount(0);
});

test('an amount opens its form for that month, which comes back to the same month', async ({
  page,
}) => {
  await openScreen(page, '/table?from=2027-02');
  const electricity = page.getByRole('button', { name: /^Électricité, Février 2027/ });
  await expect(electricity.locator('.check')).toHaveCount(0);
  await electricity.click();
  await expect(page).toHaveURL(/#\/items\/.+month=2027-02$/);
  await page.getByLabel('Montant réel').fill('104');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(heading(page)).toHaveText('Février 2027');
  await expect(electricity).toHaveAccessibleName(/104\s€, Réel, Énergie$/);
  await expect(electricity.locator('.check')).toHaveCount(1);
  await expect(page.locator('.legend')).toContainText('Montant réel déjà saisi');
  await expectNoAxeViolation(page);
});

test('the opening balance can be typed from the list', async ({ page }) => {
  await openScreen(page, '/table');
  const before = (await left(page).textContent())!;
  await page.getByRole('button', { name: /^Modifier le solde au début du mois/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Solde au début du mois' });
  await sheet.getByLabel('Solde du compte le 31 octobre au soir').fill('1000');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(sheet).toBeHidden();
  await expect(list(page)).toContainText('saisi');
  // The figure still follows the latest balance; the gap says that this opening does not fit.
  await expect(page.getByTestId('month-extra')).toContainText('à vérifier');
  await expect(left(page)).toHaveText(before);

  // Too high an opening is money spent since: a tap says how it is worked out.
  await page.getByRole('button', { name: /^Modifier le solde au début du mois/ }).click();
  await sheet.getByLabel('Solde du compte le 31 octobre au soir').fill('5000');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(sheet).toBeHidden();
  await page.getByTestId('month-spent').click();
  const why = page.getByRole('dialog', { name: 'Dépenses du quotidien' });
  await expect(why).toContainText('Votre solde saisi le 15 novembre');
  await expect(why).toContainText('Dépensé au quotidien');
  await expectNoAxeViolation(page);
  await expectTargetsBigEnough(page);
  await why.getByRole('button', { name: 'Mettre à jour mon solde' }).click();
  await expect(page.locator('[data-screen="Checkpoint"]')).toBeVisible();
});

test('items without an amount this month stay reachable under the list', async ({ page }) => {
  await openScreen(page, '/table');
  await expect(page.locator('details')).toHaveCount(0);
  await openScreen(
    page,
    '/items/new/one-off?label=Cadeau&category=Autre&amount=5000&date=2027-01-10',
  );
  await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
  await expect(list(page)).not.toContainText('Cadeau');
  await page.getByText('1 poste sans montant ce mois-ci').click();
  await expectNoAxeViolation(page);
  await expectTargetsBigEnough(page);
  await page.locator('details').getByRole('button', { name: 'Cadeau' }).click();
  await expect(page.getByLabel('Libellé')).toHaveValue('Cadeau');
});

test('a negative month has a minus sign and a warning mark', async ({ page }) => {
  await openScreen(page, '/table', { seed: 'table-long' });
  await chip(page, 'Décembre 2026').click();
  await expect(left(page)).toContainText('−');
  await expect(left(page).locator('svg')).toBeVisible();
  await expect(left(page).locator('.sr')).toContainText('moins');
  await expectNoAxeViolation(page);
});

test('a closed month says so', async ({ page }) => {
  await openScreen(page, '/table?from=2026-12', { seed: 'table-closed-years' });
  await expect(list(page)).toContainText('Clôturé');
  await expect(page.getByRole('button', { name: /^Loyer.*Clôturé, Logement$/ })).toBeVisible();
});

test('narrow phone, long names, pseudo-locale, 125 % text: nothing runs out of the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['fr', 'xx']) {
    await openScreen(page, '/table', { seed: 'table-long', lang });
    await largeText(page);
    await expectNoSidewaysScroll(page);
    const out = await list(page).evaluate(
      (el) =>
        [...el.querySelectorAll('.amount, .name')].filter((x) => {
          const r = x.getBoundingClientRect();
          return r.left < 0 || r.right > innerWidth;
        }).length,
    );
    expect(out).toBe(0);
  }
});

test('the phone turned sideways shows the table from the same month', async ({ page }) => {
  await openScreen(page, '/table?from=2027-02');
  await expect(heading(page)).toHaveText('Février 2027');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('columnheader').nth(1)).toContainText('Févr.');
  await expect(list(page)).toHaveCount(0);
});
