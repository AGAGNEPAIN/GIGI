import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  largeText,
  openScreen,
  type Scheme,
} from './helpers';

/** Moves inside the running app without reloading it (the in-memory budget stays). */
const go = (page: Page, path: string) => page.evaluate((p) => (location.hash = p), path);
const dialog = (page: Page) => page.getByRole('dialog');
/** The form's options sheet (spreading, sharing, amount changes, deletion): opened from the header. */
const openOptions = (page: Page) => page.getByRole('button', { name: 'Options' }).click();
const cell = (page: Page, text: RegExp) => page.getByRole('button', { name: text });

const FORMS: [string, string][] = [
  ['edit a recurring item', '/items/rent'],
  ['edit with a real amount', '/items/groceries?month=2026-12'],
  ['new recurring item', '/items/new/recurring'],
  [
    'new one-off item',
    '/items/new/one-off?label=Réparation voiture&category=Transport&amount=45000&date=2026-12-12',
  ],
  ['new variable item', '/items/new/variable?label=Courses&category=Alimentation&amount=25000'],
  [
    'new savings item',
    '/items/new/savings?label=Voyage&category=Épargne&amount=10000&date=2026-12-28',
  ],
  ['choice of the type', '/items/new'],
];

for (const scheme of ['light', 'dark'] as Scheme[]) {
  for (const [name, path] of FORMS) {
    test(`${name}, ${scheme}: no accessibility violation and targets of 44 px`, async ({
      page,
    }) => {
      await openScreen(page, path, { scheme });
      await expectNoAxeViolation(page);
      await expectTargetsBigEnough(page);
    });
  }
}

for (const [name, path] of FORMS) {
  test(`${name}: nothing overflows sideways (390 px, pseudo-locale, 125 % text)`, async ({
    page,
  }) => {
    await openScreen(page, path);
    await expectNoSidewaysScroll(page);
    await openScreen(page, path, { lang: 'xx' });
    await expectNoSidewaysScroll(page);
    await largeText(page);
    await expectNoSidewaysScroll(page);
    await expectTargetsBigEnough(page);
  });
}

test.describe('new item', () => {
  test('offers the four types and each leads to its form', async ({ page }) => {
    await openScreen(page, '/items/new');
    await expect(
      page.getByRole('heading', { level: 1, name: "De quoi s'agit-il ?" }),
    ).toBeVisible();
    for (const [label, type] of [
      ['Récurrent', 'recurring'],
      ['Ponctuel', 'one-off'],
      ['Variable', 'variable'],
      ['Épargne', 'savings'],
    ] as const) {
      await go(page, '/items/new');
      await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
      await expect(page.locator('[data-screen="ItemForm"]')).toHaveAttribute('data-state', type);
    }
  });

  test('"Annuler" goes back to the table, or to Simuler with its inputs when it came from there', async ({
    page,
  }) => {
    await openScreen(page, '/items/new');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
    await go(page, '/items/new?from=simulate&amount=70000&date=2026-11-20');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect.poll(() => page.url()).toContain('#/simulate?amount=70000&date=2026-11-20');
  });

  test('the simulation travels to the form: amount and date are prefilled', async ({ page }) => {
    await openScreen(page, '/items/new?from=simulate&amount=60000&date=2026-11-20');
    await page.getByRole('button', { name: /^Ponctuel/ }).click();
    await expect(page.getByLabel('Montant')).toHaveValue('600');
    await expect(page.getByRole('button', { name: /Date.*20 nov\. 2026/ })).toBeVisible();
    await expect(
      page.getByText('Cette dépense sera comptée une seule fois, le 20 novembre.'),
    ).toBeVisible();
  });
});

test.describe('item form', () => {
  test('a recurring item needs a label, an amount and a day; errors are listed', async ({
    page,
  }) => {
    await openScreen(page, '/items/new/recurring');
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Donnez un libellé au poste.');
    await expect(alert).toContainText('Saisissez un montant supérieur à zéro.');
    await expect(alert).toContainText('Choisissez le jour du mois.');
    await expect(page.locator('[data-screen="ItemForm"]')).toBeVisible();
    await expectNoAxeViolation(page);
  });

  test('a variable item has no day of the month', async ({ page }) => {
    await openScreen(page, '/items/new/recurring');
    await expect(page.getByRole('button', { name: /Jour du mois/ })).toBeVisible();
    await page.getByRole('button', { name: 'Variable', exact: true }).click();
    await expect(page.getByRole('button', { name: /Jour du mois/ })).toHaveCount(0);
    await expect(page.getByLabel('Budget par mois')).toBeVisible();
    await page.getByLabel('Libellé').fill('Restaurants');
    await page.getByLabel('Budget par mois').fill('120');
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
    await expect(page.getByRole('rowheader', { name: /Restaurants/ })).toContainText('variable');
  });

  test('the form adapts to the type: one-off has a date, savings have a goal', async ({ page }) => {
    await openScreen(page, '/items/new/recurring');
    await page.getByRole('button', { name: 'Ponctuel', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Date/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Périodicité.*Une fois/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Fin/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Épargne', exact: true }).click();
    await expect(page.getByLabel('Objectif (facultatif)')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Charge partagée' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Récurrent', exact: true }).click();
    await expect(page.getByLabel('Objectif (facultatif)')).toHaveCount(0);
  });

  test('creates a recurring item and keeps it after a reload', async ({ page }) => {
    await openScreen(page, '/items/new/recurring', { storage: 'local' });
    await page.getByLabel('Libellé').fill('Salle de sport');
    await page.getByLabel('Montant').fill('35');
    await page.getByRole('button', { name: /Jour du mois/ }).click();
    await dialog(page).getByRole('button', { name: '9', exact: true }).click();
    await expect(page.getByRole('button', { name: /Jour du mois.*9/ })).toBeVisible();
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
    const row = page.getByRole('row', { name: /Salle de sport/ });
    await expect(row).toContainText('le 9');
    await page.reload();
    await expect(page.getByRole('rowheader', { name: /Salle de sport/ })).toBeVisible();
  });

  test('picks a category from the sheet, or writes a new one', async ({ page }) => {
    await openScreen(page, '/items/new/recurring');
    await page.getByRole('button', { name: /^Catégorie/ }).click();
    await dialog(page).getByRole('button', { name: 'Transport' }).click();
    await expect(page.getByRole('button', { name: /^Catégorie\s*Transport/ })).toBeVisible();
    await page.getByRole('button', { name: /^Catégorie/ }).click();
    await dialog(page).getByLabel('Nouvelle catégorie').fill('Animaux');
    await dialog(page).getByRole('button', { name: 'Utiliser cette catégorie' }).click();
    await expect(page.getByRole('button', { name: /^Catégorie\s*Animaux/ })).toBeVisible();
  });

  test('periodicity: "tous les n mois" asks for n', async ({ page }) => {
    await openScreen(page, '/items/new/recurring');
    await page.getByRole('button', { name: /^Périodicité/ }).click();
    await dialog(page).getByRole('button', { name: 'Tous les n mois' }).click();
    await page.getByLabel('Nombre de mois').fill('4');
    await expect(page.getByRole('button', { name: /Périodicité.*Tous les 4 mois/ })).toBeVisible();
    await page.getByLabel('Nombre de mois').fill('0');
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    await expect(page.getByRole('alert')).toContainText('au moins 1');
  });

  test('picking "Une fois" as periodicity turns the item into a one-off', async ({ page }) => {
    await openScreen(page, '/items/new/recurring');
    await page.getByRole('button', { name: /^Périodicité/ }).click();
    await dialog(page).getByRole('button', { name: 'Une fois' }).click();
    await expect(page.locator('[data-screen="ItemForm"]')).toHaveAttribute('data-state', 'one-off');
  });

  test('the end cannot be before the start', async ({ page }) => {
    await openScreen(page, '/items/rent');
    await page.getByRole('button', { name: /^Fin/ }).click();
    await dialog(page).getByRole('button', { name: 'Mois précédent' }).click();
    await dialog(page).getByRole('button', { name: '1', exact: true }).click();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert')).toContainText('La fin ne peut pas être avant le début.');
    // "Sans fin" clears it again.
    await page.getByRole('button', { name: /^Fin/ }).click();
    await dialog(page).getByRole('button', { name: 'Sans fin' }).click();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  });

  test('editing the amount changes the table; "Annuler" changes nothing', async ({ page }) => {
    await openScreen(page, '/items/rent');
    await page.getByLabel('Montant').fill('820');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(cell(page, /:\s800\s€, /).first()).toBeVisible();
    await go(page, '/items/rent');
    await page.getByLabel('Montant').fill('820');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(cell(page, /:\s820\s€, /).first()).toBeVisible();
  });

  test('amount history: a change at a date leaves the earlier months alone', async ({ page }) => {
    await openScreen(page, '/items/rent');
    await expect(page.getByText('Historique des montants')).toBeVisible();
    await openOptions(page);
    await page.getByRole('button', { name: /Changer le montant/ }).click();
    await page.getByRole('button', { name: /^À partir du/ }).click();
    await dialog(page).getByRole('button', { name: 'Mois suivant' }).click();
    await dialog(page).getByRole('button', { name: 'Mois suivant' }).click();
    await dialog(page).getByRole('button', { name: '1', exact: true }).click();
    await page.getByLabel('Nouveau montant').fill('850');
    await page.getByRole('button', { name: 'Ajouter ce changement' }).click();
    await expect(page.getByText('depuis janv. 2027')).toBeVisible();
    await expect(
      page.getByText('de 1er janv. 2026 à déc. 2026').or(page.getByText(/à déc\. 2026/)),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    // Table: December still 800, January 850.
    const row = page.getByRole('row', { name: /Loyer ou crédit/ });
    const buttons = row.getByRole('button');
    await expect(buttons.nth(0)).toContainText('800');
    await expect(buttons.nth(1)).toContainText('800');
    await expect(buttons.nth(2)).toContainText('850');
  });

  test('a change of amount can be removed again, never the original amount', async ({ page }) => {
    await openScreen(page, '/items/rent');
    await openOptions(page);
    await page.getByRole('button', { name: /Changer le montant/ }).click();
    await page.getByLabel('Nouveau montant').fill('900');
    await page.getByRole('button', { name: 'Ajouter ce changement' }).click();
    await openOptions(page);
    await expect(page.getByRole('button', { name: /Retirer le changement/ })).toHaveCount(1);
    await page.getByRole('button', { name: /Retirer le changement/ }).click();
    await expect(page.getByRole('button', { name: /Retirer le changement/ })).toHaveCount(0);
  });

  test('sharing: "Ma part" gives what you pay, and the other share comes back as a reimbursement', async ({
    page,
  }) => {
    await openScreen(page, '/items/rent');
    await page.getByRole('switch', { name: 'Charge partagée' }).click();
    await page.getByLabel('Partagé avec').fill('Camille');
    await expect(page.getByLabel('Ma part')).toHaveValue('50');
    await expect(page.locator('.share-result')).toContainText(/400\s€/);
    await page.getByLabel('Ma part').fill('25');
    await expect(page.locator('.share-result')).toContainText(/200\s€/);
    await page.getByLabel('Ma part').fill('50');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const reimbursement = page.getByRole('row', { name: /Remboursement · Loyer ou crédit/ });
    await expect(reimbursement).toBeVisible();
    await expect(reimbursement.getByRole('button').first()).toContainText('400');
    // Sharing needs a person.
    await go(page, '/items/power');
    await page.getByRole('switch', { name: 'Charge partagée' }).click();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert')).toContainText('avec qui');
  });

  test('deleting an item asks for a confirmation first', async ({ page }) => {
    await openScreen(page, '/items/power');
    await openOptions(page);
    await page.getByRole('button', { name: 'Supprimer ce poste' }).click();
    await expect(dialog(page)).toContainText('Électricité');
    await dialog(page).getByRole('button', { name: 'Garder' }).click();
    await expect(page.locator('[data-screen="ItemForm"]')).toBeVisible();
    await openOptions(page);
    await page.getByRole('button', { name: 'Supprimer ce poste' }).click();
    await dialog(page).getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
    await expect(page.getByRole('rowheader', { name: /Électricité/ })).toHaveCount(0);
    await expect(page.getByRole('rowheader', { name: /Internet/ })).toBeVisible();
  });

  test('an unknown item shows a way back instead of a blank page', async ({ page }) => {
    await openScreen(page, '/items/does-not-exist');
    await expect(page.getByRole('heading', { name: 'Poste introuvable' })).toBeVisible();
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  });
});

test.describe('types', () => {
  test('one-off: the date is counted once and the projected balance of that day is shown', async ({
    page,
  }) => {
    await openScreen(
      page,
      '/items/new/one-off?label=Réparation voiture&category=Transport&amount=45000&date=2026-12-12',
    );
    await expect(
      page.getByText('Cette dépense sera comptée une seule fois, le 12 décembre.'),
    ).toBeVisible();
    await expect(page.getByText('Votre solde prévu ce jour-là :')).toBeVisible();
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    const row = page.getByRole('row', { name: /Réparation voiture/ });
    await expect(row.getByRole('button').nth(1)).toContainText('450');
    await expect(row.getByRole('button').nth(0)).toContainText('–');
    await expect(row.getByRole('button').nth(2)).toContainText('–');
  });

  test('one-off spread over 3 installments puts a third in each of three months', async ({
    page,
  }) => {
    await openScreen(
      page,
      '/items/new/one-off?label=Ordinateur&category=Loisirs&amount=60000&date=2026-11-20&mode=spread&installments=3',
    );
    await expect(
      page.getByRole('switch', { name: 'Étaler sur plusieurs mensualités' }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('Nombre de mensualités')).toHaveValue('3');
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    const buttons = page.getByRole('row', { name: /Ordinateur/ }).getByRole('button');
    for (const i of [0, 1, 2]) await expect(buttons.nth(i)).toContainText('200');
    await expect(buttons.nth(3)).toContainText('–');
  });

  test('recurring prefilled from a simulation keeps its day and its end', async ({ page }) => {
    await openScreen(
      page,
      '/items/new/recurring?label=Abonnement&category=Abonnements&amount=999&date=2026-11-20&mode=recurring&installments=3',
    );
    await expect(page.getByRole('button', { name: /Jour du mois.*20/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Fin.*janv\. 2027/ })).toBeVisible();
  });

  test('variable: shows the real amount of last month once it was entered', async ({ page }) => {
    await openScreen(page, '/items/groceries?month=2026-10');
    await page.getByLabel('Montant réel').fill('268');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await go(page, '/items/groceries');
    await expect(page.getByText('Réel du mois dernier')).toBeVisible();
    await expect(page.locator('.lastreal')).toContainText(/268\s€/);
    await expect(page.getByText(/réparti sur toute la période/)).toBeVisible();
  });

  test('savings: the goal gives the month it is reached, the months and the progress', async ({
    page,
  }) => {
    await openScreen(
      page,
      '/items/new/savings?label=Voyage&category=Épargne&amount=10000&date=2026-12-28',
    );
    await expect(page.getByText('Objectif atteint')).toHaveCount(0);
    await page.getByLabel('Objectif (facultatif)').fill('1 200');
    await expect(page.getByText('Objectif atteint en nov. 2027')).toBeVisible();
    await expect(page.getByText('12 mois')).toBeVisible();
    await expect(page.getByText(/0\s€ mis de côté/)).toBeVisible();
    const bar = page.getByRole('progressbar', { name: "Progression de l'épargne" });
    await expect(bar).toHaveAttribute('aria-valuenow', '0');
    await expect(bar).toHaveAttribute('aria-valuemax', '120000');
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    await expect(page.getByRole('rowheader', { name: /Voyage/ })).toBeVisible();
  });

  test('savings reduce the balance but are not part of the total of the expenses', async ({
    page,
  }) => {
    await openScreen(page, '/table');
    const totalBefore = await page.getByRole('row', { name: /Total des dépenses/ }).innerText();
    const restBefore = await page.getByRole('row', { name: /Solde en fin de mois/ }).innerText();
    await go(page, '/items/new/savings?label=Voyage&category=Épargne&amount=10000&date=2026-11-28');
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    await expect(page.getByRole('rowheader', { name: /Voyage/ })).toBeVisible();
    expect(await page.getByRole('row', { name: /Total des dépenses/ }).innerText()).toBe(
      totalBefore,
    );
    expect(await page.getByRole('row', { name: /Solde en fin de mois/ }).innerText()).not.toBe(
      restBefore,
    );
  });
});

test.describe('real amount of a month (optional)', () => {
  test('the item opened from a cell offers the real amount of that month', async ({ page }) => {
    await openScreen(page, '/table');
    await page
      .getByRole('row', { name: /Courses/ })
      .getByRole('button')
      .nth(1)
      .click();
    await expect(page.getByText('Montant réel de décembre')).toBeVisible();
    await expect(page.getByText(/Prévu : 250\s€/)).toBeVisible();
    await expect(
      page.getByText('Facultatif : sans montant réel, le prévu est utilisé.'),
    ).toBeVisible();
  });

  test('saving without a real amount changes nothing; entering one replaces the planned amount of that month only', async ({
    page,
  }) => {
    await openScreen(page, '/items/groceries?month=2026-12');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const row = () => page.getByRole('row', { name: /Courses/ }).getByRole('button');
    await expect(row().nth(1)).toContainText('250');
    await go(page, '/items/groceries?month=2026-12');
    await page.getByLabel('Montant réel').fill('380');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(row().nth(0)).toContainText('250');
    await expect(row().nth(1)).toContainText('380');
    await expect(row().nth(2)).toContainText('250');
    // And back to the planned amount.
    await go(page, '/items/groceries?month=2026-12');
    await page.getByRole('button', { name: 'Remettre au prévu' }).click();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(row().nth(1)).toContainText('250');
  });

  test('a real amount must be a valid amount', async ({ page }) => {
    await openScreen(page, '/items/groceries?month=2026-12');
    await page.getByLabel('Montant réel').fill('abc');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert')).toContainText('montant réel valide');
  });

  test('the real amount of a closed month is frozen', async ({ page }) => {
    await openScreen(page, '/closing/2026-10');
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    await go(page, '/items/groceries?month=2026-10');
    await expect(page.getByText('Ce mois est clôturé : le montant réel est figé.')).toBeVisible();
    await expect(page.getByLabel('Montant réel')).toHaveCount(0);
  });
});

test.describe('review fixes', () => {
  test('an item whose id starts with "new" opens as an item, not as a new form', async ({
    page,
  }) => {
    await openScreen(page, '/items/new/recurring', { storage: 'local' });
    await page.getByLabel('Libellé').fill('Newsletter');
    await page.getByLabel('Montant').fill('5');
    await page.getByRole('button', { name: /Jour du mois/ }).click();
    await dialog(page).getByRole('button', { name: '9', exact: true }).click();
    await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
    await go(page, '/items/newsletter');
    await expect(page.getByLabel('Libellé')).toHaveValue('Newsletter');
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeVisible();
  });

  test('a one-off item has no amount history card', async ({ page }) => {
    await openScreen(page, '/items/new/one-off');
    await expect(page.getByText('Historique des montants')).toHaveCount(0);
    await openScreen(page, '/items/rent');
    await expect(page.getByText('Historique des montants')).toBeVisible();
  });

  test('editing the amount of an item with several versions adds a version from the viewed month', async ({
    page,
  }) => {
    await openScreen(page, '/items/rent');
    await openOptions(page);
    await page.getByRole('button', { name: /Changer le montant/ }).click();
    await page.getByLabel('Nouveau montant').fill('850');
    await page.getByRole('button', { name: 'Ajouter ce changement' }).click();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await go(page, '/items/rent?month=2026-12');
    await page.getByLabel('Montant', { exact: true }).first().fill('900');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const buttons = page.getByRole('row', { name: /Loyer ou crédit/ }).getByRole('button');
    await expect(buttons.nth(0)).toContainText('800');
    await expect(buttons.nth(1)).toContainText('900');
  });
});
