import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Locator } from '@playwright/test';

/** What the screens do: inputs, validation, saving, recalculation, persistence, navigation with the keyboard. */
const open = async (page: Page, seed: string, path: string, today?: string, extra = '') => {
  // A fresh document each time: the screens read their link when they open (a hash change alone keeps the old one).
  await page.goto('about:blank');
  await page.goto(`/?seed=${seed}${today ? `&today=${today}` : ''}${extra}#${path}`);
  await expect(page.locator('[data-screen]').first()).toBeVisible();
};
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const press = async (page: Page, keys: string) => {
  for (const k of keys) {
    const label =
      k === ',' ? 'Virgule' : k === '-' ? 'Signe moins' : k === '<' ? 'Effacer' : undefined;
    if (label) await page.getByRole('button', { name: label }).click();
    else await page.getByRole('button', { name: k, exact: true }).click();
  }
};
/** The rows of a calculation: label (with its date) and amount, as shown. */
const sumRows = (root: Locator) =>
  root
    .locator('dl > div')
    .evaluateAll((rows) =>
      rows.map((r) => [
        r.querySelector('dt')!.textContent!.replace(/\s+/g, ' ').trim(),
        r.querySelector('dd [aria-hidden]')!.textContent!.replace(/\s+/g, ' ').trim(),
      ]),
    );
const field = (page: Page) => page.getByLabel('Solde actuel');

test.describe('home', () => {
  test('shows what is left, where it comes from, and the coming months', async ({ page }) => {
    await open(page, 'fiction', '/home');
    const home = screen(page, 'Home');
    await expect(home.getByRole('heading', { level: 1, name: 'Il vous reste' })).toBeVisible();
    await expect(home).toContainText(/2\s590\s€/);
    await expect(home).toContainText('pour vivre jusqu’au salaire du 28 déc.');
    await expect(home).toContainText(/86\s€ par jour/);
    await expect(home).toContainText('Décembre 2026');
    await expect(home).toContainText('encore 30 jours');
    await expect(home).toContainText(
      /Solde du 15 nov\. : 1\s200\s€ \+\s2\s400\s€\sde\srevenus −\s1\s010\s€\sde\scharges/,
    );
    // The balance is 13 days old: what was spent since then is not in it.
    await expect(home).toContainText('Vos dépenses depuis ne sont pas comptées');
    await expect(home.getByTestId('usual-month')).toContainText(/1\s415\s€\s*par mois/);
    await expect(home).toContainText(/pour vivre, après 985\s€ de charges/);
    await expect(home.getByRole('button', { name: /Plus serré|Mois à risque/ })).toHaveCount(0);
  });

  test('"À venir" lists the next dated operations', async ({ page }) => {
    await open(page, 'fiction-short-month', '/home');
    const card = screen(page, 'Home').locator('section').filter({ hasText: 'À venir' });
    await expect(card.getByRole('listitem').first()).toContainText('Aujourd’hui');
    await expect(card.getByRole('listitem').first()).toContainText('Salaire');
    await expect(card.getByRole('listitem').last()).toContainText(/^Puis \d+ autres/);
  });

  test('"Voir le détail" lists the operations behind the figure', async ({ page }) => {
    await open(page, 'fiction', '/home');
    await page.getByRole('button', { name: /Voir le détail/ }).click();
    await expect(screen(page, 'Today')).toBeVisible();
  });

  for (const width of [320, 390, 505, 900])
    test(`nothing overflows at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, 'fiction-short-month', '/home');
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });

  test('a coming month that does not cover its charges is named and opens its detail', async ({
    page,
  }) => {
    await open(page, 'fiction-short-month', '/home');
    const home = screen(page, 'Home');
    await expect(home).toHaveAttribute('data-state', 'risk');
    await expect(home.getByTestId('usual-month')).toContainText(/1\s015\s€\s*par mois/);
    await expect(home).toContainText(/après 985\s€ de charges et 400\s€ d’épargne/);
    const risk = home.getByRole('button', { name: /Mois à risque : octobre 2027/ });
    await expect(risk).toContainText(/Taxe foncière, 1\s200\s€/);
    await expect(risk).toContainText(/−\s185\s€/);
    await risk.click();
    await expect(page).toHaveURL(/#\/month\/2027-10$/);
    await expect(screen(page, 'MonthDetail')).toBeVisible();
  });

  test('money missing before the next income: coral card, without a figure per day', async ({
    page,
  }) => {
    await open(page, 'fiction-overdraft', '/home');
    const home = screen(page, 'Home');
    await expect(home).toHaveAttribute('data-state', 'negative');
    await expect(home.getByRole('heading', { level: 1, name: 'Il vous manque' })).toBeVisible();
    await expect(home).toContainText(/15\s€/);
    await expect(home).toContainText('pour payer ce qui est prévu avant le salaire du 1er déc.');
    await expect(home).not.toContainText('par jour');
  });

  test('stale balance and backup: banners with their actions', async ({ page }) => {
    await open(page, 'fiction-stale', '/home');
    const home = screen(page, 'Home');
    await expect(home).toContainText('Dernier solde il y a 41 jours : mettez-le à jour.');
    await expect(home).toContainText('Dernière sauvegarde il y a 61 jours.');
    await expect(home).toContainText('Décembre 2026');
    await home.getByRole('button', { name: 'Mettre à jour', exact: true }).click();
    await expect(screen(page, 'Checkpoint')).toBeVisible();
  });

  test('no banner when the balance is recent', async ({ page }) => {
    await open(page, 'fiction', '/home');
    await expect(screen(page, 'Home')).not.toContainText('Dernière sauvegarde');
    await expect(screen(page, 'Home')).not.toContainText('Dernier solde');
  });

  test('the tab bar marks the current tab and the Simuler tab opens the simulation', async ({
    page,
  }) => {
    await open(page, 'fiction', '/home');
    await expect(page.getByRole('button', { name: 'Accueil' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByRole('button', { name: 'Simuler', exact: true }).click();
    await expect(screen(page, 'Simulate')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Simuler', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

test.describe('today', () => {
  test('lists every operation from the last balance to the next income', async ({ page }) => {
    await open(page, 'fiction', '/today');
    const today = screen(page, 'Today');
    await expect(
      today.getByRole('heading', { level: 1, name: 'Le détail jusqu’au prochain revenu' }),
    ).toBeVisible();
    await expect(today).toContainText(/86\s€ par jour/);
    const rows = await sumRows(today);
    expect(rows[0]).toEqual(['Solde du 15 nov.', '1 200,00 €']);
    expect(rows.at(-1)).toEqual(['Reste pour vivre', '2 590,00 €']);
    expect(rows).toContainEqual(['Loyer ou crédit 5 déc.', '− 800,00 €']);
    expect(rows).toContainEqual(['Salaire 28 nov.', '+ 2 400,00 €']);
    expect(rows).toHaveLength(9);
  });

  test('money missing: the total says so', async ({ page }) => {
    await open(page, 'fiction-overdraft', '/today');
    const rows = await sumRows(screen(page, 'Today'));
    expect(rows.at(-1)).toEqual(['Manque', '15,00 €']);
  });

  test('fits a small screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, 'fiction', '/today');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });

  test('goes back home', async ({ page }) => {
    await open(page, 'fiction', '/today');
    await page.getByRole('button', { name: 'Accueil' }).first().click();
    await expect(screen(page, 'Home')).toBeVisible();
  });
});

test.describe('month detail', () => {
  test('a month at risk: what is missing, and every operation that explains it', async ({
    page,
  }) => {
    await open(page, 'fiction-short-month', '/month/2027-10');
    const month = screen(page, 'MonthDetail');
    await expect(month).toHaveAttribute('data-state', 'risk');
    await expect(month.getByRole('heading', { level: 1, name: 'Octobre 2027' })).toBeVisible();
    await expect(month).toContainText('Mois à risque');
    await expect(month).toContainText('Il vous manque');
    const rows = await sumRows(month);
    expect(
      rows.some(([label, amount]) => /^Taxe foncière/.test(label!) && amount === '− 1 200,00 €'),
    ).toBe(true);
    expect(rows.at(-1)).toEqual(['Manque', '185,00 €']);
    await month.getByRole('button', { name: 'Puis-je me le permettre ?' }).click();
    await expect(screen(page, 'Simulate')).toBeVisible();
  });

  test('a month that covers its charges says what it leaves to live on', async ({ page }) => {
    await open(page, 'fiction', '/month/2027-02');
    const month = screen(page, 'MonthDetail');
    await expect(month).toHaveAttribute('data-state', 'ok');
    await expect(month).toContainText('Pour vivre');
    await expect(month).not.toContainText('Mois à risque');
    expect((await sumRows(month)).at(-1)).toEqual(['Reste pour vivre', '1 415,00 €']);
  });

  test('a month outside the forecast says so and offers the way back', async ({ page }) => {
    await open(page, 'fiction', '/month/2019-01');
    await expect(screen(page, 'MonthDetail')).toContainText(
      'Ce mois n’est pas dans la période prévue.',
    );
    await page.getByRole('button', { name: 'Accueil' }).first().click();
    await expect(screen(page, 'Home')).toBeVisible();
  });
});

test.describe('checkpoint', () => {
  test('the keypad types an amount with decimals, a minus and an eraser', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint');
    await expect(field(page)).toHaveValue('');
    await press(page, '1184,50');
    await expect(field(page)).toHaveValue('1 184,50');
    await press(page, '<<<');
    await expect(field(page)).toHaveValue('1 184');
    await press(page, '-');
    await expect(field(page)).toHaveValue('-1 184');
    await press(page, '-');
    await expect(field(page)).toHaveValue('1 184');
  });

  test('accepts typing too, with spaces and a dot', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint');
    await field(page).fill('2 500.5');
    await field(page).blur();
    await expect(field(page)).toHaveValue('2 500,5');
  });

  test('shows today’s date, can change it, and the hint about negative balances', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint');
    const cp = screen(page, 'Checkpoint');
    await expect(cp).toContainText('Aujourd’hui · 28 nov.');
    await expect(cp).toContainText('Un solde négatif est possible : utilisez la touche « − ».');
    await cp.getByRole('button', { name: 'Modifier' }).click();
    const sheet = page.getByRole('dialog', { name: 'Date du solde' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: '20', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(cp).toContainText('20 nov.');
    await expect(cp).not.toContainText('Aujourd’hui · ');
  });

  test('refuses an empty amount and a date in the future, with a message', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint');
    const cp = screen(page, 'Checkpoint');
    await cp.getByRole('button', { name: 'Valider mon solde' }).click();
    await expect(cp.getByRole('alert')).toHaveText('Saisissez un montant.');
    await expect(cp).toBeVisible();
    await press(page, '500');
    await expect(cp.getByRole('alert')).toBeHidden();
    await cp.getByRole('button', { name: 'Modifier' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '29', exact: true }).click();
    await cp.getByRole('button', { name: 'Valider mon solde' }).click();
    await expect(cp.getByRole('alert')).toHaveText(
      'Choisissez une date qui n’est pas dans le futur.',
    );
    expect(new URL(page.url()).hash).toBe('#/checkpoint');
  });

  test('"Annuler" goes home without saving', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=301100');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(screen(page, 'Home')).toBeVisible();
    await expect(screen(page, 'Home')).toContainText('Solde du 15 nov.');
  });

  test('a consistent balance is saved, shown in the history and kept after a reload', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint', undefined, '&storage=local');
    await press(page, '3011');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toBeVisible();
    await expect(saved.getByRole('heading', { name: 'Solde enregistré' })).toBeVisible();
    await expect(saved).toContainText('3 011 € au 28 nov.');
    await expect(saved.getByRole('listitem')).toHaveCount(3);
    await expect(saved.getByRole('listitem').first()).toContainText('3 011 €');
    await page.reload();
    await expect(screen(page, 'CheckpointSaved').getByRole('listitem')).toHaveCount(3);
    await page.getByRole('button', { name: 'Voir mon accueil' }).click();
    await expect(screen(page, 'Home')).toContainText('Solde du 28 nov.');
  });

  test('saved: what is left to live on, and the history', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toContainText('Il vous reste');
    await expect(saved).toContainText(/2\s590\s€/);
    await expect(saved).toContainText('Historique de vos soldes');
    await expect(saved.getByRole('listitem')).toHaveCount(2);
  });

  test('cents are kept: 1 184,50 €', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=118450&date=2026-11-24');
    await expect(field(page)).toHaveValue('1 184,50');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    // 24 Nov is 9 days after the last balance and close to what was expected: no confirmation.
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toBeVisible();
    await expect(saved).toContainText('1 184,50 € au 24 nov.');
  });

  test('a very different balance asks for confirmation, side by side with the expected one', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=1184000');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const confirm = screen(page, 'ConfirmBalance');
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('heading', { name: 'Ce solde est-il correct ?' })).toBeVisible();
    await expect(confirm).toContainText('Attendu, hors quotidien');
    await expect(confirm).toContainText(/3\s575\s€/);
    await expect(confirm).toContainText('le 28 nov.');
    await expect(confirm).toContainText('Solde saisi');
    await expect(confirm).toContainText('11 840 €');
    await expect(confirm).toContainText(/\+\s8\s265\s€ d’écart/);
    // Nothing is saved yet.
    expect(await page.evaluate(() => location.hash)).toContain(
      '/checkpoint/confirm?amount=1184000&date=2026-11-28',
    );
  });

  test('"Non, je corrige" goes back with the amount filled in; "Oui" saves it', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/confirm?amount=1184000&date=2026-11-28');
    await page.getByRole('button', { name: 'Non, je corrige' }).click();
    await expect(screen(page, 'Checkpoint')).toBeVisible();
    await expect(field(page)).toHaveValue('11 840');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(screen(page, 'ConfirmBalance')).toBeVisible();
    await page.getByRole('button', { name: 'Oui, ce solde est correct' }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toContainText('11 840 € au 28 nov.');
    await expect(saved.getByRole('listitem')).toHaveCount(3);
  });

  test('a balance too low is also questioned (typing mistake in the other direction)', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=-500000');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(screen(page, 'ConfirmBalance')).toBeVisible();
    await expect(screen(page, 'ConfirmBalance')).toContainText('− 5 000 €');
  });

  test('confirm without anything to confirm goes back to the form', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/confirm');
    await expect(screen(page, 'Checkpoint')).toBeVisible();
  });

  test('a balance a few days after the previous one is saved like any other', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=118450&date=2026-11-18');
    await expect(screen(page, 'Checkpoint')).toHaveAttribute('data-state', 'new');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await expect(screen(page, 'CheckpointSaved')).toContainText('1 184,50 € au 18 nov.');
  });

  test('first balance with no earlier one is saved without confirmation', async ({ page }) => {
    await open(page, 'fiction-no-balance', '/checkpoint?amount=500000&date=2026-11-28');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
  });
});

test.describe('operations the bank has not counted yet', () => {
  const pending = (page: Page) => screen(page, 'PendingOperations');
  const answer = (page: Page, label: string, text: string) =>
    page
      .getByRole('group', { name: `${label} : déjà passé ?` })
      .getByRole('button', { name: text, exact: true });
  const submit = (page: Page) => page.getByRole('button', { name: 'Valider mon solde' }).click();
  const save = (page: Page) =>
    page.getByRole('button', { name: 'Enregistrer', exact: true }).click();

  test('nothing planned in the last days: no question', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=118450&date=2026-11-24');
    await submit(page);
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
  });

  test('a late rent is taken off what is left, asked again next time, and until it went through', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=300000', '2026-12-06', '&storage=local');
    await submit(page);
    await expect(pending(page)).toContainText('Loyer ou crédit');
    await expect(pending(page)).toContainText('Date prévue : hier, 5 déc.');
    await expect(pending(page)).toContainText('Tout est déjà passé');
    await expect(answer(page, 'Loyer ou crédit', 'Oui')).toHaveAttribute('aria-pressed', 'true');
    await answer(page, 'Loyer ou crédit', 'Pas encore').click();
    await expect(pending(page)).toContainText('800 € encore à débiter, déjà déduits');
    await save(page);
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
    await page.goto('about:blank');
    await page.goto('/?seed=fiction&today=2026-12-06&storage=local#/today');
    await expect(screen(page, 'Today')).toContainText('Loyer ou crédit');
    // Nine days later the rent is still asked about, whatever its date.
    await page.goto('about:blank');
    await page.goto('/?seed=fiction&today=2026-12-15&storage=local#/checkpoint?amount=200000');
    await submit(page);
    await expect(pending(page)).toContainText('Loyer ou crédit');
    await expect(pending(page)).toContainText('Date prévue : 5 déc.');
    await expect(pending(page)).toContainText('Assurance auto');
  });

  test('a salary not received yet explains the balance: saved without confirmation', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=90000');
    await submit(page);
    await answer(page, 'Salaire', 'Pas encore').click();
    await expect(pending(page)).toContainText('2 400 € encore à recevoir');
    await save(page);
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mon accueil' }).click();
    await expect(screen(page, 'Home')).toContainText('jusqu’au salaire du 29 nov.');
    // Editing the balance finds the answer again.
    await page.goBack();
    await page.getByRole('button', { name: 'Modifier le solde du 28 novembre' }).click();
    await submit(page);
    await expect(answer(page, 'Salaire', 'Pas encore')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the answers survive the confirmation and the way back', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=1184000');
    await submit(page);
    await answer(page, 'Salaire', 'Pas encore').click();
    await save(page);
    await expect(screen(page, 'ConfirmBalance')).toContainText(/1\s175\s€/);
    await page.getByRole('button', { name: 'Non, je corrige' }).click();
    await submit(page);
    await expect(answer(page, 'Salaire', 'Pas encore')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(field(page)).toHaveValue(/^11.840$/);
  });

  test('opened without a balance: back to the form', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/pending');
    await expect(screen(page, 'Checkpoint')).toBeVisible();
  });
});

test.describe('history: edit and delete', () => {
  test('edit opens the balance filled in; saving replaces it, nothing is added', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await page.getByRole('button', { name: 'Modifier le solde du 15 novembre' }).click();
    const cp = screen(page, 'Checkpoint');
    await expect(cp).toHaveAttribute('data-state', 'edit');
    await expect(field(page)).toHaveValue('1 200');
    await expect(cp).toContainText('15 nov.');
    await press(page, '<<');
    await press(page, '50');
    await expect(field(page)).toHaveValue('1 250');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved.getByRole('listitem')).toHaveCount(2);
    await expect(saved.getByRole('listitem').first()).toContainText('1 250 €');
    await expect(saved.getByRole('listitem').first()).toContainText('15 nov. 2026');
    await expect(saved).not.toContainText('1 200 €');
  });

  test('editing a balance does not compare it with itself (no "less than 7 days" message)', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await page.getByRole('button', { name: 'Modifier le solde du 15 novembre' }).click();
    await expect(screen(page, 'Checkpoint')).not.toContainText('Votre dernier solde date');
  });

  test('delete asks first; cancelling keeps the balance', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await page.getByRole('button', { name: 'Supprimer le solde du 15 octobre' }).click();
    const sheet = page.getByRole('dialog', { name: 'Supprimer ce solde ?' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText(
      'Les chiffres sont recalculés sans ce solde. Les mois clôturés ne changent pas.',
    );
    await sheet.getByRole('button', { name: 'Annuler' }).click();
    await expect(sheet).toBeHidden();
    await expect(screen(page, 'CheckpointSaved').getByRole('listitem')).toHaveCount(2);
  });

  test('deleting an older balance changes nothing to the figure, and the only one left is kept', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await page.getByRole('button', { name: 'Supprimer le solde du 15 octobre' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved.getByRole('listitem')).toHaveCount(1);
    await expect(saved).toContainText('Gardez au moins un solde');
    await expect(saved.getByRole('button', { name: /Supprimer le solde/ })).toHaveCount(0);
    // An older balance has no part in the figure.
    await page.getByRole('button', { name: 'Voir mon accueil' }).click();
    await expect(screen(page, 'Home')).toContainText(/2\s590\s€/);
  });
});

test.describe('simulate', () => {
  const verdict = (sim: Locator, title: 'Oui' | 'Non') =>
    sim.getByRole('group', { name: title, exact: true });

  test('"yes": what would be left with the purchase, per day too', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=30000&date=2026-11-28');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'yes');
    await expect(verdict(sim, 'Oui')).toContainText(
      /Il vous resterait 2\s290\s€ jusqu’au salaire du 28 déc\., soit 76\s€ par jour au lieu de 86\s€\./,
    );
    await expect(sim).toContainText(/Achat 300\s€/);
    await expect(sim).toContainText(/Reste 2\s290\s€/);
    await expect(sim.getByText('Pour que ça passe')).toHaveCount(0);
  });

  test('"no": the amount missing, and a way out that opens that alternative', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=300000&date=2026-11-28');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'no');
    await expect(verdict(sim, 'Non')).toContainText(
      /Même sans rien dépenser d’autre, il manquerait 410\s€ avant le salaire du 28 déc\./,
    );
    const advice = sim.getByRole('region', { name: 'Pour que ça passe' });
    const spread = advice.getByRole('button', { name: /Étaler sur 3 mois/ });
    await expect(spread).toContainText(/1\s000\s€ par mois/);
    expect((await spread.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await spread.click();
    const sp = screen(page, 'SimulateSpread');
    await expect(sp).toHaveAttribute('data-state', 'yes');
    await expect(sp.getByRole('button', { name: /^3\s*mois/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('"no" just before a pay: waiting for it is proposed', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=130000&date=2026-11-20', '2026-11-20');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'no');
    await sim.getByRole('button', { name: /Attendre le salaire du 28 nov\./ }).click();
    await expect(page.getByLabel('Montant')).toHaveValue(/^1\s?300$/);
    await expect(sim).toHaveAttribute('data-state', 'yes');
    expect(new URL(page.url()).hash).toBe('#/simulate?amount=130000&date=2026-11-28');
  });

  test('home and simulator agree: what is left passes, one euro more does not', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?amount=259000&date=2026-11-28');
    await expect(screen(page, 'Simulate')).toHaveAttribute('data-state', 'yes');
    await open(page, 'fiction', '/simulate?amount=259100&date=2026-11-28');
    await expect(screen(page, 'Simulate')).toHaveAttribute('data-state', 'no');
  });

  test('a number of installments out of the usual choices is shown and selected', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate/spread?amount=79100&date=2026-11-28&installments=5');
    const sp = screen(page, 'SimulateSpread');
    await expect(sp.getByRole('button', { name: /^5\s*mois/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      sp.getByRole('group', { name: 'Nombre de mensualités' }).getByRole('button'),
    ).toHaveCount(5);
  });

  test('typing an amount updates the verdict as you type; clearing it empties the result', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    const amount = page.getByLabel('Montant');
    await amount.fill('300');
    await expect(sim).toHaveAttribute('data-state', 'yes');
    await amount.fill('2590,50');
    await expect(sim).toHaveAttribute('data-state', 'no');
    await amount.fill('abc');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    await amount.fill('');
    await expect(sim).toHaveAttribute('data-state', 'empty');
  });

  test('empty form: how to read the verdict, what passes today, and quick amounts that fill the field', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    await expect(sim.getByRole('heading', { name: 'Comment lire le verdict' })).toBeVisible();
    const line = sim.getByText(/^Jusqu’à .* passent aujourd’hui\.$/);
    await expect(line).toBeVisible();
    // The figure is exact: that amount gives "yes", one more euro does not.
    const text = (await line.textContent())!;
    const max = Number(text.replace(/[^\d]/g, ''));
    expect(max).toBeGreaterThan(0);
    const amount = page.getByLabel('Montant');
    await amount.fill(String(max));
    await expect(sim).toHaveAttribute('data-state', 'yes');
    await amount.fill(String(max + 1));
    await expect(sim).not.toHaveAttribute('data-state', 'yes');
    await amount.fill('');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    // Quick amounts: six targets of at least 44 px; one tap fills the amount and shows the verdict.
    const group = sim.getByRole('group', { name: 'Choix rapides' });
    await expect(group.getByRole('button')).toHaveCount(6);
    for (const b of await group.getByRole('button').all())
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await group.getByRole('button', { name: '50 €', exact: true }).click();
    await expect(amount).toHaveValue(/50/);
    await expect(sim).not.toHaveAttribute('data-state', 'empty');
    await expect(sim.getByRole('group', { name: 'Choix rapides' })).toHaveCount(0);
  });

  test('changing the date changes the result: before the pay it does not fit, after it does', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?amount=130000&date=2026-11-20', '2026-11-20');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'no');
    await sim.getByRole('button', { name: /Date/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Date de la dépense' });
    await sheet.getByRole('button', { name: '28', exact: true }).click();
    await expect(sim.getByRole('button', { name: /Date/ })).toContainText('28 nov.');
    await expect(sim).toHaveAttribute('data-state', 'yes');
  });

  test('the frequency control: once, every month, spread', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=10000&date=2026-11-20');
    const sim = screen(page, 'Simulate');
    const once = sim.getByRole('button', { name: 'Une fois', exact: true });
    const monthly = sim.getByRole('button', { name: 'Chaque mois', exact: true });
    await expect(once).toHaveAttribute('aria-pressed', 'true');
    const result = async () =>
      (await sim.getByRole('group', { name: /Oui|Non/ }).innerText()).replace(/\s+/g, ' ');
    const single = await result();
    await monthly.click();
    await expect(monthly).toHaveAttribute('aria-pressed', 'true');
    await expect(once).toHaveAttribute('aria-pressed', 'false');
    expect(await result()).not.toBe(single);
    await sim.getByRole('button', { name: 'Étalé', exact: true }).click();
    await expect(screen(page, 'SimulateSpread')).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#/simulate/spread?amount=10000&date=2026-11-20');
  });

  test('"Étalé" without an amount asks for one and stays', async ({ page }) => {
    await open(page, 'fiction', '/simulate');
    await page.getByRole('button', { name: 'Étalé', exact: true }).click();
    await expect(screen(page, 'Simulate')).toContainText('Saisissez d’abord un montant.');
    await expect(page.getByRole('button', { name: 'Une fois', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('"Ajouter comme poste" carries the purchase to the new item screen, saves nothing', async ({
    page,
  }) => {
    await open(
      page,
      'fiction',
      '/simulate?amount=70000&date=2026-11-20',
      undefined,
      '&storage=local',
    );
    await page.getByRole('button', { name: 'Chaque mois' }).click();
    await page.getByRole('button', { name: 'Ajouter comme poste' }).click();
    expect(new URL(page.url()).hash).toBe(
      '#/items/new?amount=70000&date=2026-11-20&mode=recurring',
    );
    // The simulation is throwaway: the budget is the same as before.
    await page.goto('/?seed=fiction&storage=local#/checkpoint/saved');
    await expect(screen(page, 'CheckpointSaved').getByRole('listitem')).toHaveCount(2);
  });

  test('a bad amount or date in the link is ignored', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=abc&date=2026-02-30');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    await expect(sim.getByRole('button', { name: /Date/ })).toContainText('28 nov.');
  });
});

test.describe('spread', () => {
  test('2, 3, 4 or 6 monthly installments: the choice changes the plan and the result', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate/spread?amount=60000&date=2026-11-20');
    const sp = screen(page, 'SimulateSpread');
    await expect(sp.getByRole('heading', { name: 'Étaler l’achat' })).toBeVisible();
    await expect(sp).toContainText('Achat de 600 € le 20 nov. réparti en mensualités égales.');
    const choice = (n: number) =>
      sp
        .getByRole('group', { name: 'Nombre de mensualités' })
        .getByRole('button', { name: new RegExp(`^${n}\\s*mois`) });
    await expect(choice(3)).toHaveAttribute('aria-pressed', 'true');
    await expect(sp).toContainText('3 mensualités de');
    await expect(sp).toContainText('200 €');
    const result = async () => (await sp.getByRole('group', { name: 'Oui' }).innerText()).trim();
    const seen = new Set([await result()]);
    for (const [n, part] of [
      [2, '300 €'],
      [4, '150 €'],
      [6, '100 €'],
    ] as const) {
      await choice(n).click();
      await expect(choice(n)).toHaveAttribute('aria-pressed', 'true');
      await expect(choice(3)).toHaveAttribute('aria-pressed', 'false');
      await expect(sp).toContainText(`${n} mensualités de`);
      await expect(sp).toContainText(part);
      seen.add(await result());
    }
    expect(seen.size).toBe(4);
  });

  test('what the installments leave now, then in the following months', async ({ page }) => {
    await open(page, 'fiction', '/simulate/spread?amount=300000&date=2026-11-28');
    const sp = screen(page, 'SimulateSpread');
    await expect(sp).toHaveAttribute('data-state', 'yes');
    await expect(sp).toContainText(/Il vous resterait 1\s590\s€ jusqu’au salaire du 28 déc\./);
    await expect(sp).toContainText(/Puis 415\s€ par mois au lieu de 1\s415\s€, pendant 2 mois\./);
  });

  test('cents that do not divide evenly are said to be approximate', async ({ page }) => {
    await open(page, 'fiction', '/simulate/spread?amount=10000&date=2026-11-20');
    await expect(screen(page, 'SimulateSpread')).toContainText('3 mensualités d’environ');
  });

  test('"Ajouter comme poste étalé" carries the plan; "Simuler" goes back with the same purchase', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate/spread?amount=60000&date=2026-11-20');
    await page.getByRole('button', { name: '4 mois' }).click();
    await page.getByRole('button', { name: 'Ajouter comme poste étalé' }).click();
    expect(new URL(page.url()).hash).toBe(
      '#/items/new?amount=60000&date=2026-11-20&mode=spread&installments=4',
    );
    await open(page, 'fiction', '/simulate/spread?amount=60000&date=2026-11-20');
    await page.getByRole('button', { name: 'Simuler', exact: true }).first().click();
    await expect(screen(page, 'Simulate')).toBeVisible();
    await expect(page.getByLabel('Montant')).toHaveValue('600');
  });

  test('without an amount it asks for one', async ({ page }) => {
    await open(page, 'fiction', '/simulate/spread');
    await expect(screen(page, 'SimulateSpread')).toContainText('Saisissez d’abord un montant.');
  });
});

test.describe('without any balance', () => {
  test('home, today and the simulator stay usable and point to the balance', async ({ page }) => {
    await open(page, 'fiction-no-balance', '/home');
    const home = screen(page, 'Home');
    await expect(home).toHaveAttribute('data-state', 'no-balance');
    await expect(home.getByRole('heading', { name: 'Indiquez votre solde réel' })).toBeVisible();
    await home.getByRole('button', { name: 'Mettre à jour mon solde' }).click();
    await expect(screen(page, 'Checkpoint')).toBeVisible();
    await open(page, 'fiction-no-balance', '/today');
    await expect(screen(page, 'Today')).toHaveAttribute('data-state', 'no-balance');
    await open(page, 'fiction-no-balance', '/simulate?amount=10000');
    await expect(screen(page, 'Simulate')).toHaveAttribute('data-state', 'empty');
  });

  test('the first balance can be saved on an empty history', async ({ page }) => {
    await open(page, 'fiction-no-balance', '/checkpoint?amount=250000');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toBeVisible();
    await expect(saved.getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Voir mon accueil' }).click();
    await expect(screen(page, 'Home')).toContainText('Solde du 28 nov.');
  });
});

test.describe('review fixes', () => {
  test('a purchase beyond the forecast gives a message, never a verdict', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=30000&date=2028-01-15');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'out-of-range');
    await expect(sim).toContainText('GIGI ne regarde pas après le 27 déc.');
  });

  test('a purchase dated before the last balance shows the day it is counted on', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?amount=30000&date=2026-11-10');
    await expect(screen(page, 'Simulate')).toContainText('Compté le 16 nov.');
  });

  test('a balance on a day that already has one warns before saving', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=100000&date=2026-11-15');
    await expect(screen(page, 'Checkpoint')).toContainText('Vous avez déjà un solde à cette date');
  });

  test('a stale balance older than 13 months still shows the home figures and the banner', async ({
    page,
  }) => {
    await open(page, 'fiction', '/home', '2028-03-01');
    const home = screen(page, 'Home');
    await expect(home).not.toHaveAttribute('data-state', 'no-balance');
    await expect(home).toContainText('Il vous reste');
    await expect(home).toContainText('mettez-le à jour');
  });

  test('a malformed month in the path is "not found", not a crash', async ({ page }) => {
    await open(page, 'fiction', '/month/%E0%A4%A');
    await expect(screen(page, 'MonthDetail')).toHaveAttribute('data-state', 'not-found');
  });
});
