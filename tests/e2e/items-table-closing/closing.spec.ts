import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  largeText,
  openScreen,
  type Scheme,
} from './helpers';

const go = (page: Page, path: string) => page.evaluate((p) => (location.hash = p), path);
const row = (page: Page, label: string) => page.getByRole('row', { name: new RegExp(label) });

const SCREENS: [string, string, string][] = [
  ['closing', '/closing/2026-10', 'fiction'],
  ['closing confirmed', '/closing/2026-10/done', 'fiction-closed'],
];

for (const scheme of ['light', 'dark'] as Scheme[]) {
  for (const [name, path, seed] of SCREENS) {
    test(`${name}, ${scheme}: no accessibility violation and targets of 44 px`, async ({
      page,
    }) => {
      await openScreen(page, path, { scheme, seed });
      await expectNoAxeViolation(page);
      await expectTargetsBigEnough(page);
    });
  }
}

for (const [name, path, seed] of SCREENS) {
  test(`${name}: nothing overflows sideways (390 px, pseudo-locale, 125 % text)`, async ({
    page,
  }) => {
    await openScreen(page, path, { seed });
    await expectNoSidewaysScroll(page);
    await openScreen(page, path, { seed, lang: 'xx' });
    await expectNoSidewaysScroll(page);
    await largeText(page);
    await expectNoSidewaysScroll(page);
    await expectTargetsBigEnough(page);
  });
}

test.describe('closing a month', () => {
  test('shows planned and actual side by side, with the month name in the button', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-10');
    await expect(page.getByRole('heading', { level: 1, name: 'Clôturer octobre' })).toBeVisible();
    await expect(page.getByText('Comparez le prévu et le réel.')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Octobre 2026' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Prévu' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Réel' })).toBeVisible();
    for (const label of [
      'Solde d’ouverture',
      'Revenus',
      'Prélèvements',
      'Dépenses courantes',
      'Non suivies',
      'Solde final',
    ])
      await expect(page.getByRole('rowheader', { name: label })).toBeVisible();
    await expect(row(page, 'Revenus')).toContainText(/\+\s2\s?400\s€/);
    await expect(row(page, 'Prélèvements')).toContainText(/−\s985\s€/);
    await expect(row(page, 'Dépenses courantes')).toContainText(/−\s310\s€/);
    await expect(page.getByRole('button', { name: 'Clôturer octobre' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Plus tard' })).toBeVisible();
    await expect(
      page.getByText(
        'Une fois clôturé, le mois ne sera plus recalculé, même si vous modifiez un solde.',
      ),
    ).toBeVisible();
  });

  test('the per-day sentence is computed from the data (33 € in the fiction data)', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-10');
    await expect(page.locator('.perday')).toContainText(/33\s€/);
    await expect(page.locator('.perday')).toContainText(
      'par jour de dépenses non suivies ce mois-ci.',
    );
    // Another month, another estimate: December has 31 estimated days at the same rate.
    await go(page, '/closing/2026-12');
    await expect(page.getByRole('heading', { level: 1, name: 'Clôturer décembre' })).toBeVisible();
    await expect(page.locator('.perday')).toContainText(/33\s€/);
  });

  test('one tap closes the month and shows the confirmation', async ({ page }) => {
    await openScreen(page, '/closing/2026-10', { storage: 'local' });
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    expect(page.url()).toContain('#/closing/2026-10/done');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Octobre est\s+clôturé\./);
    await expect(
      page.getByText('Les montants réels ont remplacé les prévus. Ce mois ne sera plus recalculé.'),
    ).toBeVisible();
    await expect(page.getByText('Dépenses non suivies')).toBeVisible();
    await expect(page.locator('.card')).toContainText(/33\s€\spar jour/);
    await expect(page.locator('.card')).toContainText(/Écart avec le prévu\s*0\s€/);
    await expect(page.getByText('Octobre 2026 · clôturé')).toBeVisible();
    // Persisted: after a reload the month is still closed, so the closing screen shows its confirmation.
    await page.reload();
    await go(page, '/closing/2026-10');
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
  });

  test('"Plus tard" goes back to the table and closes nothing', async ({ page }) => {
    await openScreen(page, '/closing/2026-10', { storage: 'local' });
    await page.getByRole('button', { name: 'Plus tard' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
    await go(page, '/closing/2026-10');
    await expect(page.locator('[data-screen="Closing"]')).toBeVisible();
  });

  test('"Tableau" at the top goes back to the table too', async ({ page }) => {
    await openScreen(page, '/closing/2026-10');
    await page.getByRole('button', { name: 'Tableau' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  });

  test('the closed month is frozen: later changes to the budget do not move it', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-10');
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    const final = await page.locator('.card').first().innerText();
    // Change an amount of the budget, then look at the confirmation again.
    await go(page, '/items/rent');
    await page.getByLabel('Montant').fill('1200');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await go(page, '/closing/2026-10/done');
    expect(await page.locator('.card').first().innerText()).toBe(final);
  });

  test('the confirmation can be undone: the month is reopened and can be closed again', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-10/done', { seed: 'fiction-closed', storage: 'local' });
    await expect(page.getByRole('button', { name: 'Retour au tableau' })).toBeVisible();
    await page.getByRole('button', { name: 'Annuler la clôture' }).click();
    await expect(page.locator('[data-screen="Closing"]')).toBeVisible();
    expect(page.url()).toContain('#/closing/2026-10');
    await page.reload();
    await expect(page.locator('[data-screen="Closing"]')).toBeVisible();
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
  });

  test('"Retour au tableau" shows the table', async ({ page }) => {
    await openScreen(page, '/closing/2026-10');
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await page.getByRole('button', { name: 'Retour au tableau' }).click();
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  });

  test('the actual column differs from the planned one only through real amounts entered on items', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-10');
    await expect(row(page, 'Dépenses courantes')).toContainText(/−\s310\s€.*−\s310\s€/s);
    // Enter the real amount of the groceries of October (282 instead of 250), as the user may do.
    await go(page, '/items/groceries?month=2026-10');
    await page.getByLabel('Montant réel').fill('282');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await go(page, '/closing/2026-10');
    await expect(row(page, 'Dépenses courantes')).toContainText(/−\s310\s€.*−\s342\s€/s);
    await expect(row(page, 'Prélèvements')).toContainText(/−\s985\s€.*−\s985\s€/s);
    // Closing keeps both columns and the gap with the plan shows on the confirmation.
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('.card')).toContainText(/Écart avec le prévu\s*−\s32\s€/);
  });

  test('a malformed month falls back to the month before the current one', async ({ page }) => {
    await openScreen(page, '/closing/abc');
    await expect(page.getByRole('heading', { level: 1, name: 'Clôturer octobre' })).toBeVisible();
  });

  test('the confirmation of a month that is not closed leads back to its closing screen', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-10/done');
    await expect(page.locator('[data-screen="Closing"]')).toBeVisible();
  });

  test('the current month cannot be closed: a message says so and the button is disabled', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-11');
    await expect(page.getByText('Ce mois n’est pas encore terminé.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clôturer novembre' })).toBeDisabled();
  });

  test('a month before the budget start cannot be closed', async ({ page }) => {
    await openScreen(page, '/closing/2025-12');
    await expect(page.getByText('Ce mois est antérieur au début du budget.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clôturer décembre' })).toBeDisabled();
  });

  test('the previous month must be closed first', async ({ page }) => {
    await openScreen(page, '/closing/2026-11', { today: '2026-12-10' });
    await expect(page.getByText('Clôturez d’abord octobre.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clôturer novembre' })).toBeDisabled();
    await go(page, '/closing/2026-10');
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    await go(page, '/closing/2026-11');
    await expect(page.getByRole('button', { name: 'Clôturer novembre' })).toBeEnabled();
  });

  test('a month cannot be reopened while a later one is closed', async ({ page }) => {
    await openScreen(page, '/closing/2026-10', { today: '2026-12-10' });
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await go(page, '/closing/2026-11');
    await page.getByRole('button', { name: 'Clôturer novembre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    await go(page, '/closing/2026-10/done');
    await expect(page.getByText('Annulez d’abord la clôture de novembre.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Annuler la clôture' })).toBeDisabled();
  });

  test('the confirmation hides the per-day row when nothing is untracked', async ({ page }) => {
    await openScreen(page, '/closing/2026-10/done', { seed: 'fiction-closed' });
    await expect(page.getByText('Dépenses non suivies')).toBeVisible();
    await openScreen(page, '/closing/2026-10', { seed: 'fiction-no-provision' });
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    await expect(page.getByText('Dépenses non suivies')).toHaveCount(0);
  });

  test('closing with an envelope freezes it and says what was spent', async ({ page }) => {
    await openScreen(page, '/closing/2026-10', {
      seed: 'fiction-closing-envelope',
      storage: 'local',
    });
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    const living = page.getByTestId('closing-living');
    await expect(living).toContainText(/Vie courante : 528\s€ dépensés sur 774,15\s€/);
    await expect(living).not.toContainText('Dépassé');
    // The figure is the one stored with the month. The table shows the frozen estimate instead: its column must add up
    // to the frozen closing balance.
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('gigi:data:budget')!));
    expect(stored.data.closedMonths[0].living).toEqual({ budget: 77415, spent: 52800 });
    await go(page, '/table?from=2026-10');
    await expect(row(page, 'Non suivies').first()).toContainText(
      /Non suivies\s*estimation\s*774,15\s€/,
    );
  });

  test('over the envelope: the row is coral and says by how much', async ({ page }) => {
    await openScreen(page, '/closing/2026-10', { seed: 'fiction-envelope-over' });
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    const living = page.getByTestId('closing-living');
    await expect(living).toContainText(/Vie courante : 528\s€ dépensés sur 206,40\s€/);
    await expect(living).toContainText(/Dépassé de 321,60\s€/);
    await expect(living).toHaveClass(/over/);
    await expectNoAxeViolation(page);
  });

  test('closing without an envelope shows no living row and stores nothing more', async ({
    page,
  }) => {
    await openScreen(page, '/closing/2026-10', { storage: 'local' });
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    await expect(page.getByTestId('closing-living')).toHaveCount(0);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('gigi:data:budget')!));
    expect(stored.data.closedMonths[0]).not.toHaveProperty('living');
  });
});

test('closing: the planned and actual amounts of the final balance never touch', async ({
  page,
}) => {
  await openScreen(page, '/closing/2026-10', { seed: 'fiction-envelope', today: '2026-11-28' });
  const cells = row(page, 'Solde final').getByRole('cell');
  const [planned, actual] = await cells.evaluateAll((els) =>
    els.map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return { left: r.left, right: r.right };
    }),
  );
  expect(actual!.left - planned!.right).toBeGreaterThanOrEqual(8);
});
