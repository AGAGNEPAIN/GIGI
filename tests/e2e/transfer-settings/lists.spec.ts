import { expect, test } from '@playwright/test';
import { clearKeypad, open, screen, stored, typeOnKeypad } from './helpers';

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
    await expect(page.getByRole('button', { name: /Vente d’un vélo/ })).toContainText('Le 5 déc.');
    await expect(page.getByRole('button', { name: /Vente d’un vélo/ })).toContainText('150 €');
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

test.describe('events', () => {
  test('the list gives each event its dates and linked items, with switches', async ({ page }) => {
    await open(page, '/settings/events');
    await expect(page.getByRole('heading', { name: 'Événements' })).toBeVisible();
    await expect(
      page.getByText('Un événement active ou arrête un groupe de postes.'),
    ).toBeVisible();
    const rows = page.locator('main .row');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Garde d’enfant');
    await expect(rows.nth(0)).toContainText('Jusqu’en juin 2027 · 2 postes liés');
    await expect(rows.nth(1)).toContainText('Déménagement');
    await expect(rows.nth(1)).toContainText('Dès le 1er mars 2027 · 2 postes liés');
    await expect(rows.nth(2)).toContainText('Voyage d’été');
    await expect(rows.nth(2)).toContainText('Juillet 2027 · 3 postes liés');
    await expect(page.getByRole('switch', { name: 'Activer Déménagement' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByRole('switch', { name: 'Activer Voyage d’été' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(
      page.getByText(
        'Exemple : « Déménagement » remplace l’ancien loyer par le nouveau à la date choisie.',
      ),
    ).toBeVisible();
  });

  test('switching an event off takes it out of the budget, switching it on puts it back', async ({
    page,
  }) => {
    await open(page, '/settings/events');
    const budget = async () =>
      (await stored(page, 'budget')).data.events.map((e: { id: string }) => e.id);
    const off = async () =>
      (await stored(page, 'budget')).data.events
        .filter((e: { enabled?: boolean }) => e.enabled === false)
        .map((e: { id: string }) => e.id);
    expect(await budget()).toEqual(['moving', 'childcare-event', 'summer-trip']);
    expect(await off()).toEqual(['summer-trip']);
    await page.getByRole('switch', { name: 'Activer Déménagement' }).click();
    await expect(page.getByRole('switch', { name: 'Activer Déménagement' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    // Switched off stays in the list of events, with a flag.
    expect(await budget()).toEqual(['moving', 'childcare-event', 'summer-trip']);
    expect(await off()).toEqual(['moving', 'summer-trip']);
    await page.getByRole('switch', { name: 'Activer Voyage d’été' }).click();
    await expect(page.getByRole('switch', { name: 'Activer Voyage d’été' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(await off()).toEqual(['moving']);
    await page.reload();
    await expect(page.getByRole('switch', { name: 'Activer Voyage d’été' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByRole('switch', { name: 'Activer Déménagement' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await page.getByRole('button', { name: 'Réglages' }).first().click();
    await expect(page.getByRole('button', { name: /Événements/ })).toContainText('2 actifs');
  });

  test('a new event stops or activates the items ticked, from a date, with a plain sentence', async ({
    page,
  }) => {
    await open(page, '/settings/events/new');
    await expect(page.getByRole('button', { name: 'Créer l’événement' })).toBeDisabled();
    await page.getByLabel('Nom de l’événement').fill('Voiture en panne');
    await page.getByRole('button', { name: 'Arrête des postes' }).click();
    await page.getByRole('button', { name: /^Date/ }).click();
    await sheet(page).getByRole('button', { name: '1', exact: true }).click();
    await page.getByLabel(/Assurance auto/).check();
    await page.getByLabel(/Carburant/).check();
    await expect(page.getByTestId('event-sentences')).toContainText(
      's’arrêtent : Assurance auto, Carburant',
    );
    await page.getByRole('button', { name: 'Créer l’événement' }).click();
    await expect(screen(page, 'Events')).toBeVisible();
    await expect(page.getByRole('button', { name: /Voiture en panne/ })).toContainText(
      'Dès le 1er nov. 2026',
    );
    const added = (await stored(page, 'budget')).data.events.at(-1);
    expect(added).toMatchObject({
      id: 'voiture-en-panne',
      name: 'Voiture en panne',
      date: '2026-11-01',
      activates: [],
      stops: ['car', 'fuel'],
    });
  });

  test('the form opens pre-filled from the address, and editing keeps the other effect', async ({
    page,
  }) => {
    await open(
      page,
      '/settings/events/new?name=D%C3%A9m%C3%A9nagement&date=2027-03-01&items=new-rent',
    );
    await expect(page.getByLabel('Nom de l’événement')).toHaveValue('Déménagement');
    await expect(page.getByRole('button', { name: /^Date/ })).toContainText('1er mars 2027');
    await expect(page.getByRole('button', { name: /^Fin/ })).toContainText('Sans fin');
    await expect(page.getByLabel(/Nouveau loyer/)).toBeChecked();
    await expect(page.getByLabel(/Électricité/)).not.toBeChecked();
    await open(page, '/settings/events/moving');
    await expect(page.getByRole('heading', { name: 'Modifier l’événement' })).toBeVisible();
    await expect(page.getByLabel(/Nouveau loyer/)).toBeChecked();
    await page.getByRole('button', { name: 'Arrête des postes' }).click();
    await expect(page.getByLabel(/Loyer ou crédit/)).toBeChecked();
    await page.getByLabel('Nom de l’événement').fill('Nouveau logement');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const moving = (await stored(page, 'budget')).data.events.find(
      (e: { id: string }) => e.id === 'moving',
    );
    expect(moving).toMatchObject({
      name: 'Nouveau logement',
      activates: ['new-rent'],
      stops: ['rent'],
    });
  });

  test('an event can be deleted after confirming, and a switched-off one can be edited', async ({
    page,
  }) => {
    await open(page, '/settings/events/summer-trip');
    await page.getByLabel('Nom de l’événement').fill('Vacances');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('button', { name: /Vacances/ })).toBeVisible();
    const trip = (await stored(page, 'budget')).data.events.find(
      (e: { id: string }) => e.id === 'summer-trip',
    );
    expect(trip).toMatchObject({ name: 'Vacances', enabled: false });
    expect((await stored(page, 'budget')).data.events).toHaveLength(3);
    await page.getByRole('button', { name: /Vacances/ }).click();
    await page.getByRole('button', { name: 'Supprimer cet événement' }).click();
    await sheet(page).getByRole('button', { name: 'Annuler' }).click();
    await page.getByRole('button', { name: 'Supprimer cet événement' }).click();
    await sheet(page).getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(screen(page, 'Events')).toBeVisible();
    await expect(page.getByRole('button', { name: /Vacances/ })).toHaveCount(0);
    expect((await stored(page, 'budget')).data.events.map((e: { id: string }) => e.id)).toEqual([
      'moving',
      'childcare-event',
    ]);
  });

  test('the back link returns to the settings', async ({ page }) => {
    await open(page, '/settings/events');
    await page.getByRole('button', { name: 'Réglages' }).first().click();
    await expect(page).toHaveURL(/#\/settings$/);
  });
});

test.describe('scenarios', () => {
  test('the list starts with the current budget and shows each low point, computed by the engine', async ({
    page,
  }) => {
    await open(page, '/settings/scenarios');
    await expect(page.getByRole('heading', { name: 'Scénarios' })).toBeVisible();
    await expect(page.getByText('Comparez des variantes de votre budget.')).toBeVisible();
    const cards = page.locator('[data-scenario]');
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toContainText('Budget actuel');
    await expect(cards.nth(0)).toContainText('Votre budget de référence');
    await expect(cards.nth(1)).toContainText('Sans voiture');
    await expect(cards.nth(1)).toContainText('Sans Assurance auto, Carburant');
    await expect(cards.nth(2)).toContainText('Nouvel appartement');
    await expect(cards.nth(2)).toContainText('Loyer ou crédit à 950 € dès le 1er mars 2027');
    const low = async (id: string) =>
      (
        await page.getByTestId(`low-point-${id}`).locator('[aria-hidden="true"]').innerText()
      ).replace(/\s/g, ' ');
    const current = await low('current');
    expect(current).toMatch(/€$/);
    // Removing the car costs less than keeping it: its low point is higher than the current budget's.
    const num = (s: string) =>
      Number(
        s
          .replace(/[\s\u00a0\u202f€]/g, '')
          .replace('−', '-')
          .replace(',', '.'),
      );
    expect(num(await low('no-car'))).toBeGreaterThan(num(current));
    await expect(
      page.getByRole('img', { name: /Courbe du solde : budget actuel et scénario Sans voiture/ }),
    ).toBeVisible();
  });

  test('a scenario card selects that scenario on the chart', async ({ page }) => {
    await open(page, '/settings/scenarios');
    await page.locator('[data-scenario="no-car"]').click();
    await expect(page).toHaveURL(/#\/settings\/scenarios$/);
    await expect(
      page.getByRole('img', { name: /Courbe du solde : budget actuel et scénario Sans voiture/ }),
    ).toBeVisible();
  });

  test('another scenario can be shown on the chart', async ({ page }) => {
    await open(page, '/settings/scenarios');
    await page.getByRole('button', { name: 'Nouvel appartement', exact: true }).click();
    await expect(page.getByRole('img', { name: /scénario Nouvel appartement/ })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Modifier « Nouvel appartement »' }),
    ).toBeVisible();
  });

  test('a new scenario removes items and shows its low point live, then is saved', async ({
    page,
  }) => {
    await open(page, '/settings/scenarios/new');
    await expect(page.getByRole('button', { name: 'Créer le scénario' })).toBeDisabled();
    await expect(page.getByText('Copie de votre budget actuel')).toBeVisible();
    const lowBefore = await page.getByTestId('form-low-point').innerText();
    await page.getByLabel('Nom du scénario').fill('Sans abonnements');
    await page.getByLabel(/Retirer « Abonnements »/).check();
    await expect(page.getByRole('button', { name: 'Créer le scénario' })).toBeEnabled();
    expect(await page.getByTestId('form-low-point').innerText()).not.toBe(lowBefore);
    await page.getByRole('button', { name: 'Créer le scénario' }).click();
    await expect(screen(page, 'Scenarios')).toBeVisible();
    await expect(page.locator('[data-scenario]')).toHaveCount(4);
    await expect(page.getByText('Sans Abonnements').first()).toBeVisible();
    const saved = (await stored(page, 'budget')).data.scenarios.at(-1);
    expect(saved).toEqual({
      id: 'sans-abonnements',
      name: 'Sans abonnements',
      remove: ['subs'],
      changes: [],
    });
    // The budget itself is untouched.
    expect(
      (await stored(page, 'budget')).data.items.find((p: { id: string }) => p.id === 'subs').end,
    ).toBeUndefined();
  });

  test('an amount or a date can be changed instead of removing an item', async ({ page }) => {
    await open(page, '/settings/scenarios/new');
    await page.getByLabel('Nom du scénario').fill('Loyer à 900');
    await page.getByRole('button', { name: '+ Changer un montant ou une date' }).click();
    await expect(sheet(page).getByRole('button', { name: 'Ajouter ce changement' })).toBeDisabled();
    await sheet(page).getByRole('button', { name: 'Loyer ou crédit' }).click();
    await clearKeypad(page);
    await typeOnKeypad(page, '900');
    await sheet(page)
      .getByRole('button', { name: /^À partir du/ })
      .click();
    await sheet(page).getByRole('button', { name: '1', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'Ajouter ce changement' }).click();
    await expect(page.getByLabel(/Changer « Loyer ou crédit »/)).toBeChecked();
    await expect(page.locator('label', { hasText: 'Changer « Loyer ou crédit »' })).toContainText(
      '900 € dès le 1er nov. 2026',
    );
    await page.getByRole('button', { name: 'Créer le scénario' }).click();
    const saved = (await stored(page, 'budget')).data.scenarios.at(-1);
    expect(saved.changes).toEqual([{ itemId: 'rent', amount: 90000, effectiveFrom: '2026-11-01' }]);
  });

  test('the form opens pre-filled from the address, and a scenario can be edited and deleted', async ({
    page,
  }) => {
    await open(page, '/settings/scenarios/new?name=Sans%20voiture&remove=car,fuel');
    await expect(page.getByLabel('Nom du scénario')).toHaveValue('Sans voiture');
    await expect(page.getByLabel(/Retirer « Assurance auto »/)).toBeChecked();
    await expect(page.getByLabel(/Retirer « Carburant »/)).toBeChecked();
    await expect(page.getByLabel(/Retirer « Abonnements »/)).not.toBeChecked();
    await open(page, '/settings/scenarios/no-car');
    await expect(page.getByRole('heading', { name: 'Modifier le scénario' })).toBeVisible();
    await page.getByLabel(/Retirer « Carburant »/).uncheck();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    expect((await stored(page, 'budget')).data.scenarios[0].remove).toEqual(['car']);
    await page.getByRole('button', { name: 'Modifier « Sans voiture »' }).click();
    await page.getByRole('button', { name: 'Supprimer ce scénario' }).click();
    await sheet(page).getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(screen(page, 'Scenarios')).toBeVisible();
    expect((await stored(page, 'budget')).data.scenarios.map((s: { id: string }) => s.id)).toEqual([
      'new-flat',
    ]);
  });

  test('with no saved scenario only the current budget is shown', async ({ page }) => {
    await open(page, '/settings/scenarios', { seed: 'fiction' });
    await expect(page.locator('[data-scenario]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Nouveau scénario' })).toBeVisible();
    await expect(page.getByRole('img')).toHaveCount(0);
  });
});
