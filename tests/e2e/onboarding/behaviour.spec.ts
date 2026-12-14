import { expect, test, type Page } from '@playwright/test';

// The phone is French: the proposed language, currency and number format follow it.
test.use({ locale: 'fr-FR' });

const open = (page: Page, seed: string, path: string, extra = '') =>
  page.goto(`/?seed=${seed}&today=2026-11-28${extra}#${path}`);

/** What the app stored (the page uses localStorage when `storage=local` is asked). */
async function stored<T>(page: Page, key: string): Promise<T | undefined> {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(`gigi:data:${k}`);
    return raw === null ? undefined : JSON.parse(raw);
  }, key);
}
interface StoredBudget {
  data: {
    budget: { currency: { code: string }; periodStartDay: number; untrackedMonthly?: number };
    items: {
      id: string;
      label: string;
      type: string;
      dayOfMonth?: number;
      end?: string;
      sharing?: { person: string; rateBp: number };
      spread?: { installments: number };
      versions: { amount: number }[];
    }[];
    incomes: { label: string; type: string; dayOfMonth: number }[];
    checkpoints: { id: string; date: string; amount: number }[];
    closedMonths: unknown[];
  };
}

const heading = (page: Page) => page.locator('h1');
const next = (page: Page) => page.getByRole('button', { name: 'Continuer' });

/** Clicks "Continuer" until the review screen. */
async function advanceToReview(page: Page) {
  for (let i = 0; i < 16; i++) {
    if ((await page.locator('[data-screen="OnboardingReview"]').count()) > 0) return;
    await next(page).click();
    await page.waitForTimeout(80);
  }
}

test.describe('a complete first run', () => {
  test('from the first screen to a saved budget', async ({ page }) => {
    await open(page, 'none', '/', '&storage=local');
    await expect(page).toHaveURL(/#\/start$/);
    await page.getByRole('button', { name: /Commencer de zéro/ }).click();

    // One welcome screen, then the numbered steps
    await expect(heading(page)).toContainText('Voyez venir');
    await expect(page.getByRole('button', { name: 'Suivant' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Configurer mon budget' }).click();

    // Step 1: balance (required); the language and currency are a chip, not a step
    await expect(page.locator('[data-screen="OnboardingBalance"]')).toBeVisible();
    const bar = page.getByRole('progressbar');
    await expect(bar).toHaveAttribute('aria-valuenow', '1');
    await expect(bar).toHaveAttribute('aria-valuemax', '6');
    await expect(page.getByText('Étape 1 sur 6')).toBeVisible();
    await expect(page.getByRole('button', { name: /^EUR · Français$/ })).toBeVisible();
    await expect(next(page)).toBeDisabled();
    await page.getByLabel('Solde du compte').fill('1200');
    await next(page).click();

    // Step 2: incomes (required); the month starts on the salary day when asked
    await expect(page.locator('[data-screen="OnboardingIncome"]')).toBeVisible();
    await expect(page.getByText('Étape 2 sur 6')).toBeVisible();
    await expect(next(page)).toBeDisabled();
    await expect(page.getByRole('checkbox', { name: /Mon mois commence le jour/ })).toHaveCount(0);
    await page.getByRole('button', { name: '+ Ajouter un revenu' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByLabel('Libellé')).toHaveValue('Salaire');
    await sheet.getByLabel('Montant').fill('2400');
    await sheet.getByRole('button', { name: '28', exact: true }).click();
    await sheet.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('2 400 € · le 28')).toBeVisible();
    const startOnSalary = page.getByRole('checkbox', { name: /Mon mois commence le jour/ });
    await expect(startOnSalary).toBeChecked();
    await expect(page.getByText('Le 28 de chaque mois')).toBeVisible();
    // The box lines up with the left edge of the screen's content (18 px), without the browser's own margin.
    expect(Math.abs((await startOnSalary.boundingBox())!.x - 18)).toBeLessThanOrEqual(1);
    await next(page).click();

    // Step 3: fixed charges, a running total
    await expect(page.locator('[data-screen="OnboardingFixedCharges"]')).toBeVisible();
    await expect(page.getByText('Étape 3 sur 6')).toBeVisible();
    await expect(page.getByText('Total des charges fixes')).toBeVisible();
    for (const [label, amount, day] of [
      ['Loyer ou crédit', '800', '5'],
      ['Électricité', '90', '10'],
    ] as const) {
      await page.getByRole('checkbox', { name: label }).check();
      const dlg = page.getByRole('dialog');
      await dlg.getByLabel('Montant').fill(amount);
      await dlg.getByRole('button', { name: day, exact: true }).click();
      await dlg.getByRole('button', { name: 'Enregistrer' }).click();
      await expect(page.getByRole('dialog')).toBeHidden();
    }
    await expect(page.getByText('800 € · le 5')).toBeVisible();
    await expect(page.locator('.total').first()).toContainText('890 €');
    // A free item
    await page.getByRole('button', { name: '+ Ajouter un autre poste' }).click();
    const free = page.getByRole('dialog');
    await free.getByLabel('Libellé').fill('Cantine');
    await free.getByLabel('Montant').fill('50');
    await free.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.locator('.total').first()).toContainText('940 €');
    await next(page).click();

    // Step 4: the living envelope, one amount
    await expect(page.locator('[data-screen="OnboardingProvision"]')).toBeVisible();
    await expect(page.getByText('Étape 4 sur 6')).toBeVisible();
    await page.getByLabel('Vie courante par mois').fill('900');
    await next(page).click();

    // Step 5: review, with the annex screens listed under "Compléter plus tard"
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await expect(page.getByText('Étape 5 sur 6')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Compléter plus tard' })).toBeVisible();
    await expect(page.getByText('Solde de départ')).toBeVisible();
    await expect(page.getByText(/^1\s200\s€$/)).toBeVisible();
    await expect(page.getByText(/2\s400\s€ \/ mois/)).toBeVisible();
    await expect(page.getByText(/940\s€ \/ mois/)).toBeVisible();
    expect(await stored(page, 'budget')).toBeUndefined();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();

    await expect(page).toHaveURL(/#\/home$/);
    const budget = await stored<StoredBudget>(page, 'budget');
    expect(budget!.data.incomes).toHaveLength(1);
    expect(budget!.data.incomes[0]).toMatchObject({
      label: 'Salaire',
      type: 'base',
      dayOfMonth: 28,
    });
    expect(budget!.data.budget.periodStartDay).toBe(28);
    // The envelope is a single amount on the budget, not a variable item.
    expect(budget!.data.budget.untrackedMonthly).toBe(90000);
    const labels = budget!.data.items.map((i) => i.label).sort();
    expect(labels).toEqual(['Cantine', 'Loyer ou crédit', 'Électricité'].sort());
    expect(budget!.data.checkpoints).toEqual([
      { id: 'cp-start', date: '2026-11-28', amount: 120000 },
    ]);
    // The draft is gone.
    expect(await stored(page, 'draft')).toBeUndefined();
  });
});

test.describe('validation', () => {
  test('the balance may be negative, but must be an amount', async ({ page }) => {
    await open(page, 'none', '/onboarding/balance');
    const field = page.getByLabel('Solde du compte');
    await expect(next(page)).toBeDisabled();
    await field.fill('-');
    await expect(next(page)).toBeDisabled();
    await field.fill('abc');
    await expect(next(page)).toBeDisabled();
    await field.fill('-1184,50');
    await expect(next(page)).toBeEnabled();
    await field.fill('0');
    await expect(next(page)).toBeEnabled();
    await expect(
      page.getByText('Un solde négatif est possible : ajoutez le signe moins.'),
    ).toBeVisible();
  });

  test('an income needs a label and an amount above zero', async ({ page }) => {
    await open(page, 'none', '/onboarding/income');
    await page.getByRole('button', { name: '+ Ajouter un revenu' }).click();
    const sheet = page.getByRole('dialog');
    const save = sheet.getByRole('button', { name: 'Enregistrer' });
    await expect(save).toBeDisabled();
    await sheet.getByLabel('Montant').fill('0');
    await expect(save).toBeDisabled();
    await sheet.getByLabel('Montant').fill('1 500,50');
    await expect(save).toBeEnabled();
    await sheet.getByLabel('Libellé').fill('');
    await expect(save).toBeDisabled();
    await sheet.getByLabel('Libellé').fill('Prime');
    await save.click();
    await expect(page.getByText(/1\s500,50\s€ · le 1/)).toBeVisible();
  });

  test('cancelling the sheet leaves the charge unchecked', async ({ page }) => {
    await open(page, 'none', '/onboarding/fixed-charges');
    const box = page.getByRole('checkbox', { name: 'Gaz' });
    await box.check();
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await expect(box).not.toBeChecked();
    await expect(page.locator('.total').first()).toContainText('0 €');
  });

  test('unchecking a charge removes it from the total', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/fixed-charges');
    const total = page.locator('.total').first();
    await expect(total).toContainText('1 010 €');
    await page.getByRole('checkbox', { name: 'Loyer ou crédit' }).uncheck();
    await expect(total).toContainText('210 €');
  });

  test('a periodic charge shows its periodicity and counts per month', async ({ page }) => {
    await open(page, 'none', '/onboarding/fixed-charges');
    await page.getByRole('checkbox', { name: 'Assurance habitation' }).check();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Montant').fill('1200');
    await dlg.getByRole('button', { name: 'Annuel' }).click();
    await dlg.getByRole('button', { name: /^Mois de la prochaine échéance/ }).click();
    await page.getByRole('dialog').last().getByRole('button', { name: 'Mars' }).click();
    await dlg.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('1 200 € · le 1er · annuel')).toBeVisible();
    await expect(page.locator('.total').first()).toContainText('100 €');
  });

  test('the earlier balance must be at least 30 days old', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/provision');
    await expect(next(page)).toBeEnabled();
    await expect(page.getByText('Dépenses non suivies estimées')).toBeVisible();
    await expect(page.getByText(/33\s€ par jour/)).toBeVisible();
    await page.getByRole('button', { name: /^Date/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Mois suivant' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '20', exact: true }).click();
    await expect(next(page)).toBeDisabled();
    await expect(
      page.getByText('La date doit être d’au moins 30 jours avant aujourd’hui.'),
    ).toBeVisible();
    await expect(page.getByText('Dépenses non suivies estimées')).toHaveCount(0);
  });

  test('an end date cannot be before this month', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/loans');
    await page.getByRole('button', { name: /^Crédit conso/ }).click();
    await page.getByRole('button', { name: /^Année/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: '2026' }).click();
    await page.getByRole('button', { name: /^Mois/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Janvier' }).click();
    // January 2026 is before November: the app moves it to the current month.
    await expect(page.getByText('Fin : novembre 2026')).toBeVisible();
    await expect(next(page)).toBeEnabled();
    await page.getByRole('button', { name: 'Sans fin' }).last().click();
    await expect(page.getByText('Fin : novembre 2026')).toHaveCount(0);
  });
});

test.describe('month start and charge end', () => {
  test('the income checkbox sets the first day of the month, and only shows for a salary day other than 1', async ({
    page,
  }) => {
    await open(page, 'onboarding-full', '/onboarding/income', '&storage=local');
    const box = page.getByRole('checkbox', { name: /Mon mois commence le jour/ });
    await expect(box).toBeChecked();
    await box.uncheck();
    await next(page).click();
    await page.goto('/?storage=local#/onboarding/review');
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const { data } = (await stored<StoredBudget>(page, 'budget'))!;
    expect(data.budget.periodStartDay).toBe(1);

    // A salary on the 1st leaves nothing to ask.
    await open(page, 'none', '/onboarding/income');
    await page.getByRole('button', { name: '+ Ajouter un revenu' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Montant').fill('2000');
    await sheet.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText(/2\s000\s€ · le 1er/)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /Mon mois commence le jour/ })).toHaveCount(0);
  });

  test('a fixed charge can end on a date, set in its entry sheet', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/fixed-charges', '&storage=local');
    await page.getByRole('button', { name: '+ Ajouter un autre poste' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Libellé').fill('Prêt auto');
    await dlg.getByLabel('Montant').fill('150');
    await dlg.getByRole('button', { name: /^Se termine le/ }).click();
    await page.getByRole('dialog').last().getByRole('button', { name: 'Mois suivant' }).click();
    await page.getByRole('dialog').last().getByRole('button', { name: '15', exact: true }).click();
    await expect(dlg.getByRole('button', { name: 'Retirer la date de fin' })).toBeVisible();
    await dlg.getByRole('button', { name: 'Enregistrer' }).click();
    await page.goto('/?storage=local#/onboarding/review');
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    const { data } = (await stored<StoredBudget>(page, 'budget'))!;
    expect(data.items.find((i) => i.label === 'Prêt auto')!.end).toBe('2026-12-15');
  });
});

test.describe('annual expenses', () => {
  test('spread preview with equal and unequal installments', async ({ page }) => {
    await open(page, 'none', '/onboarding/annual');
    await page.getByLabel('Libellé').fill('Taxe foncière');
    await page.getByLabel('Montant').fill('600');
    await page.getByRole('button', { name: /^Mois/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Septembre' }).click();
    await page.getByRole('button', { name: /^Jour/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: '15', exact: true }).click();
    await page.getByRole('switch', { name: 'Étaler sur plusieurs mois' }).click();
    await expect(
      page.getByText('Soit 10 mensualités de 60 €, de septembre à juin. Le total reste de 600 €.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Moins' }).click();
    await expect(
      page.getByText(/Soit 9 mensualités d’environ 66,67\s€, de septembre à mai\./),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Plus' }).click();
    await page.getByRole('button', { name: 'Plus' }).click();
    await expect(page.getByText(/Soit 11 mensualités/)).toBeVisible();
  });

  test('continuing with a half-filled form is refused, a filled form is saved', async ({
    page,
  }) => {
    await open(page, 'none', '/onboarding/annual', '&storage=local');
    await page.getByLabel('Libellé').fill('Travaux');
    await expect(next(page)).toBeDisabled();
    await page.getByLabel('Montant').fill('900');
    await expect(next(page)).toBeEnabled();
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    const draft = await stored<{
      step: string;
      state: { annuals: { label: string; amount: number }[] };
    }>(page, 'draft');
    // An annex goes back to the review, not to the next annex.
    expect(draft!.step).toBe('review');
    expect(draft!.state.annuals).toMatchObject([{ label: 'Travaux', amount: 90000 }]);
  });
});

test.describe('sharing', () => {
  test('shares items, names the person and shows my part', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/sharing');
    await expect(
      page.getByText('Soit 400 € de loyer et 125 € de courses par mois pour vous.'),
    ).toBeVisible();
    await page.getByRole('button', { name: /^Courses/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ma part : 25 %' }).click();
    await expect(page.getByText(/Soit 400\s€ de loyer et 62,50\s€ de courses/)).toBeVisible();
    await page.getByRole('button', { name: /^Courses/ }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Ne plus partager ce poste' })
      .click();
    await expect(page.getByRole('button', { name: /^Courses/ })).toHaveCount(0);
    await page.getByRole('button', { name: '+ Partager un autre poste' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Électricité/ })
      .click();
    await expect(page.getByRole('button', { name: /^Électricité/ })).toBeVisible();
  });

  test('a shared item needs the persons name', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/sharing');
    await page.getByLabel('Avec qui ?').fill('');
    await page.getByLabel('Avec qui ?').blur();
    await expect(next(page)).toBeDisabled();
    await expect(page.getByText('Indiquez avec qui vous partagez pour continuer.')).toBeVisible();
    await page.getByRole('switch', { name: 'Je partage certaines charges' }).click();
    await expect(next(page)).toBeEnabled();
  });
});

test.describe('draft and resume', () => {
  test('the draft is saved at every step and offered at the next launch', async ({ page }) => {
    await open(page, 'none', '/start', '&storage=local');
    await page.getByRole('button', { name: /Commencer de zéro/ }).click();
    await page.getByRole('button', { name: 'Passer' }).click();
    await expect(page.locator('[data-screen="OnboardingBalance"]')).toBeVisible();
    await page.getByLabel('Solde du compte').fill('1200');
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingIncome"]')).toBeVisible();
    const draft = await stored<{ step: string; state: { balance: number; savedAt: string } }>(
      page,
      'draft',
    );
    expect(draft!.step).toBe('income');
    expect(draft!.state.balance).toBe(120000);
    expect(draft!.state.savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

    // The app is closed and opened again: the first screen offers to resume.
    await page.goto('/?storage=local#/');
    await expect(page.locator('[data-screen="ResumeDraft"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reprendre à l’étape 2' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Progression enregistrée' })).toBeVisible();
    await page.getByRole('button', { name: 'Reprendre à l’étape 2' }).click();
    await expect(page.locator('[data-screen="OnboardingIncome"]')).toBeVisible();
    // Earlier answers are still there.
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page.getByLabel('Solde du compte')).toHaveValue('1 200');
  });

  test('every change inside a step is saved too', async ({ page }) => {
    await open(page, 'none', '/onboarding/balance', '&storage=local');
    await page.getByLabel('Solde du compte').fill('-250');
    await expect
      .poll(
        async () => (await stored<{ state: { balance: number } }>(page, 'draft'))?.state.balance,
      )
      .toBe(-25000);
  });

  test('starting again forgets the draft and nothing else', async ({ page }) => {
    await open(page, 'draft-partial', '/start', '&storage=local');
    await expect(page.locator('[data-screen="ResumeDraft"]')).toBeVisible();
    await expect(page.getByText('Dernière modification : 28 nov. à 21 h 14')).toBeVisible();
    await expect(page.getByText('Charges fixes').first()).toBeVisible();
    await page.getByRole('button', { name: 'Recommencer de zéro' }).click();
    await expect(page.locator('[data-screen="Welcome"]')).toBeVisible();
    expect(await stored(page, 'draft')).toBeUndefined();
    await page.getByRole('button', { name: /Commencer de zéro/ }).click();
    await page.getByRole('button', { name: 'Passer' }).click();
    // The answers are gone: the balance is empty again.
    await expect(page.getByLabel('Solde du compte')).toHaveValue('');
  });

  test('a damaged draft does not break the screens', async ({ page }) => {
    await page.goto('/?seed=none&storage=local#/start');
    await page.evaluate(() =>
      localStorage.setItem(
        'gigi:data:draft',
        JSON.stringify({ step: 'nope', state: { incomes: 7, balance: 'x' } }),
      ),
    );
    await page.goto('/?storage=local#/start');
    await expect(page.locator('[data-screen="ResumeDraft"]')).toBeVisible();
    await page.getByRole('button', { name: /Reprendre à l’étape 1/ }).click();
    await expect(page.locator('[data-screen="OnboardingBalance"]')).toBeVisible();
    await page.goto('/?storage=local#/onboarding/income');
    await expect(page.locator('[data-screen="OnboardingIncome"]')).toBeVisible();
  });
});

test.describe('resuming a draft saved by the long funnel', () => {
  const resumeAt = async (page: Page, step: string, label: string, screen: string) => {
    await page.addInitScript(
      (draft) => localStorage.setItem('gigi:data:draft', JSON.stringify(draft)),
      { step, state: { savedAt: '2026-11-28T21:14' } },
    );
    await open(page, 'none', '/start', '&storage=local');
    await page.getByRole('button', { name: label }).click();
    await expect(page.locator(`[data-screen="${screen}"]`)).toBeVisible();
  };

  for (const [step, label, screen] of [
    ['language', 'Reprendre à l’étape 1', 'OnboardingBalance'],
    ['month-start', 'Reprendre à l’étape 3', 'OnboardingFixedCharges'],
    ['variable', 'Reprendre à l’étape 4', 'OnboardingProvision'],
    ['sharing', 'Reprendre à l’étape 4', 'OnboardingProvision'],
    ['reminder', 'Reprendre à l’étape 5', 'OnboardingReview'],
  ] as const) {
    test(`a draft stopped at "${step}" resumes on the next step of the funnel`, async ({
      page,
    }) => {
      await resumeAt(page, step, label, screen);
    });
  }
});

test.describe('annex screens, opened from the review', () => {
  const annexes = [
    ['Langue et devise', 'OnboardingLanguage'],
    ['Verrouillage', 'OnboardingLock'],
    ['Prêts et fins', 'OnboardingLoans'],
    ['Dépenses annuelles', 'OnboardingAnnual'],
    ['Partage de charges', 'OnboardingSharing'],
    ['Rappel mensuel', 'OnboardingReminder'],
  ] as const;

  for (const [name, screen] of annexes) {
    test(`"${name}" opens from "Compléter plus tard" and comes back to the review`, async ({
      page,
    }) => {
      await open(page, 'onboarding-full', '/onboarding/review');
      await page.getByRole('button', { name, exact: true }).click();
      await expect(page.locator(`[data-screen="${screen}"]`)).toBeVisible();
      // No step number and no way to skip: the screen says where it goes back to.
      await expect(page.getByText('Retour à la vérification')).toBeVisible();
      await expect(page.getByText(/Étape \d sur 6/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Passer cette étape' })).toHaveCount(0);
      await expect(page.getByRole('progressbar')).toHaveCount(0);
      await page.getByRole('button', { name: 'Retour' }).click();
      await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    });
  }

  test('continuing from an annex goes back to the review with the answer kept', async ({
    page,
  }) => {
    await open(page, 'onboarding-full', '/onboarding/review', '&storage=local');
    await page.getByRole('button', { name: 'Rappel mensuel', exact: true }).click();
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    expect((await stored<{ step: string }>(page, 'draft'))!.step).toBe('review');
  });
});

test.describe('the living envelope step', () => {
  test('"Je ne sais pas encore" goes on without an envelope', async ({ page }) => {
    await open(page, 'draft-partial', '/onboarding/provision', '&storage=local');
    await expect(page.getByText('Étape 4 sur 6')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Passer cette étape' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Je ne sais pas encore' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const { data } = (await stored<StoredBudget>(page, 'budget'))!;
    expect(data.budget.untrackedMonthly).toBeUndefined();
    expect(data.checkpoints.map((c) => c.id)).toEqual(['cp-start']);
  });

  test('an amount is kept, and the earlier balance only suggests one', async ({ page }) => {
    await open(page, 'draft-partial', '/onboarding/provision', '&storage=local');
    const field = page.getByLabel('Vie courante par mois');
    await expect(field).toHaveValue('');
    await page.getByRole('button', { name: 'Estimer à partir d’un ancien solde' }).click();
    await page.getByLabel('Solde à cette date').fill('2000');
    // Nothing is filled in without a tap.
    await expect(field).toHaveValue('');
    await page.getByRole('button', { name: /^Utiliser .* par mois/ }).click();
    await expect(field).not.toHaveValue('');
    await field.fill('750');
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    const { data } = (await stored<StoredBudget>(page, 'budget'))!;
    expect(data.budget.untrackedMonthly).toBe(75000);
  });
});

test.describe('phone services', () => {
  test('the reminder annex asks no permission and stores the day of the main income', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { asked: number }).asked = 0;
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        value: {
          permission: 'default',
          requestPermission: async () => {
            (window as unknown as { asked: number }).asked++;
            return 'granted';
          },
        },
      });
    });
    await open(page, 'onboarding-full', '/onboarding/reminder', '&storage=local');
    await expect(page.locator('[data-screen="OnboardingReminder"]')).toBeVisible();
    await expect(
      page.getByText(/Une fois par mois, GIGI vous demande votre solde réel/),
    ).toBeVisible();
    // On by default, on the day the main income arrives.
    await expect(page.getByRole('switch', { name: 'Me rappeler chaque mois' })).toBeChecked();
    await expect(page.getByText('28 du mois')).toBeVisible();
    await expect(page.getByText(/s’affiche dans l’application/)).toBeVisible();
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0);
    const settings = await stored<{ reminderDay?: number }>(page, 'settings');
    expect(settings?.reminderDay).toBe(28);
  });

  test('turning the reminder off stores no reminder day', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/reminder', '&storage=local');
    await page.getByRole('switch', { name: 'Me rappeler chaque mois' }).click();
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const settings = await stored<{ reminderDay?: number }>(page, 'settings');
    expect(settings?.reminderDay).toBeUndefined();
  });

  test('the lock choice, with its code, goes to the lock service only when the onboarding is finished', async ({
    page,
  }) => {
    await open(page, 'onboarding-full', '/onboarding/lock', '&storage=local');
    const lock = async () =>
      page.evaluate(() => {
        const raw = localStorage.getItem('gigi:data:settings');
        return raw ? (JSON.parse(raw).lock ?? null) : null;
      });
    await expect(page.getByRole('radio', { name: /Biométrie/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // Continue with a lock chosen: the code is asked first (a screen of its own).
    await next(page).click();
    await expect(page.locator('[data-screen="LockPinSetup"]')).toBeVisible();
    for (const digit of '1234')
      await page.getByRole('button', { name: digit, exact: true }).click();
    for (const digit of '1234')
      await page.getByRole('button', { name: digit, exact: true }).click();
    // The device offers no biometrics in the test browser: the screen says so and the code alone is used.
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    expect(await lock()).toBeNull();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect(await lock()).toMatchObject({ kind: 'pin', failedAttempts: 0 });
  });

  test('"no lock" leaves the phone lock off', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/lock', '&storage=local');
    const lock = async () =>
      page.evaluate(() => {
        const raw = localStorage.getItem('gigi:data:settings');
        return raw ? (JSON.parse(raw).lock ?? null) : null;
      });
    await page.getByRole('radio', { name: /Pas de verrouillage/ }).click();
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect(await lock()).toBeNull();
  });
});

test.describe('estimation of untracked spending', () => {
  test('the review shows the rate worked out from the earlier balance', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/review');
    await expect(page.getByText(/33\s€ \/ jour/)).toBeVisible();
    await expect(page.getByText('Aucun mois à risque dans les 12 prochains mois')).toBeVisible();
    await expect(page.getByText(/Sans solde d’il y a un mois/)).toHaveCount(0);
  });
});

test.describe('review: coherence warnings never block', () => {
  test('no charge: a warning, and the budget can still be created', async ({ page }) => {
    await open(page, 'draft-partial', '/onboarding/review');
    await expect(
      page.getByText('Aucune charge saisie : le solde prévu sera trop optimiste.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voir mon budget' })).toBeEnabled();
  });

  test('charges above income: a warning and a useful projection, still not blocking', async ({
    page,
  }) => {
    await open(page, 'draft-partial', '/onboarding/fixed-charges');
    await page.getByRole('checkbox', { name: 'Loyer ou crédit' }).check();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Montant').fill('3000');
    await dlg.getByRole('button', { name: 'Enregistrer' }).click();
    await next(page).click();
    await page.getByRole('button', { name: 'Je ne sais pas encore' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await expect(
      page.getByText(/Vos charges \(3\s000\s€\) dépassent vos revenus \(2\s400\s€\)/),
    ).toBeVisible();
    await expect(
      page.getByText(/mois à risque dans les 12 prochains mois\. Point le plus bas : −/),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voir mon budget' })).toBeEnabled();
    // The warning leads back to the step that can fix it.
    await page.getByRole('button', { name: 'Modifier' }).first().click();
    await expect(page.locator('[data-screen="OnboardingFixedCharges"]')).toBeVisible();
  });

  test('an annual amount typed as monthly is flagged', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/fixed-charges', '&storage=local');
    await page.getByRole('checkbox', { name: 'Gaz' }).check();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Montant').fill('2400');
    await dlg.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.locator('.total').first()).toContainText('3 410 €');
    await page.goto('/?storage=local#/onboarding/review');
    await expect(
      page.getByText(
        /« Gaz » \(2\s400\s€ par mois\) est bien plus élevé que les autres postes de la catégorie Énergie/,
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voir mon budget' })).toBeEnabled();
  });

  test('an incomplete answer set blocks the end and points to the step', async ({ page }) => {
    await open(page, 'none', '/onboarding/review');
    await expect(page.getByRole('button', { name: 'Voir mon budget' })).toBeDisabled();
    await expect(page.getByText('Il manque des réponses à l’étape 1.')).toBeVisible();
    await page.getByRole('button', { name: 'Compléter' }).click();
    await expect(page.locator('[data-screen="OnboardingBalance"]')).toBeVisible();
  });
});

test.describe('the saved budget', () => {
  test('carries what was answered: loan end, spread, sharing, earlier checkpoint, currency', async ({
    page,
  }) => {
    await open(page, 'onboarding-full', '/onboarding/review', '&storage=local');
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const { data } = (await stored<StoredBudget>(page, 'budget'))!;
    expect(data.budget.currency.code).toBe('EUR');
    expect(data.budget.periodStartDay).toBe(28);
    expect(data.items.find((i) => i.id === 'loan')!.end).toBe('2028-03-31');
    expect(data.items.find((i) => i.id === 'tax')).toMatchObject({
      type: 'one-off',
      spread: { installments: 10 },
    });
    expect(data.items.find((i) => i.id === 'rent')!.sharing).toMatchObject({
      person: 'Alex',
      rateBp: 5000,
    });
    expect(data.items.find((i) => i.id === 'groceries')!.dayOfMonth).toBeUndefined();
    expect(data.checkpoints.map((c) => c.id).sort()).toEqual(['cp-earlier', 'cp-start']);
    expect(await stored(page, 'draft')).toBeUndefined();
    const settings = await stored<{ reminderDay?: number; language: string }>(page, 'settings');
    expect(settings).toMatchObject({ reminderDay: 28, language: 'fr' });
  });

  test('the chosen currency is kept', async ({ page }) => {
    // The currency can only be changed before any amount is typed.
    await open(page, 'none', '/onboarding/balance', '&storage=local');
    await page.getByRole('button', { name: /^EUR · / }).click();
    await page.getByRole('button', { name: /^Devise/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dollar américain ($)' }).click();
    await expect(page.getByText(/1\s234,56\s\$/)).toBeVisible();
    await next(page).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/onboarding/balance'));
    await page.getByLabel('Solde du compte').fill('1200');
    await next(page).click();
    await page.getByRole('button', { name: '+ Ajouter un revenu' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Montant').fill('2400');
    await sheet.getByRole('button', { name: 'Enregistrer' }).click();
    await advanceToReview(page);
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    const { data } = (await stored<StoredBudget>(page, 'budget'))!;
    expect(data.budget.currency.code).toBe('USD');
  });
});

test.describe('redoing the configuration from the settings', () => {
  test('starts from the current budget and erases nothing', async ({ page }) => {
    await open(page, 'fiction', '/start', '&storage=local');
    await expect(page.locator('[data-screen="Welcome"]')).toBeVisible();
    const before = (await stored<StoredBudget>(page, 'budget'))!;
    await page.getByRole('button', { name: /Commencer de zéro/ }).click();
    await page.getByRole('button', { name: 'Passer' }).click();
    await page.getByLabel('Solde du compte').fill('1500');
    await expect(next(page)).toBeEnabled();
    // The currency of an existing budget cannot change.
    await page.getByRole('button', { name: /^EUR · / }).click();
    await page.getByRole('button', { name: /^Devise/ }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.getByRole('button', { name: 'Retour' }).click();
    await page.evaluate(() => (location.hash = '#/onboarding/balance'));
    await expect(page.getByLabel('Solde du compte')).toHaveValue('1 500');
    await next(page).click();
    // The salary and the charges of the current budget are already there.
    await expect(page.getByText('2 400 € · le 28')).toBeVisible();
    await next(page).click();
    await expect(page.locator('.total').first()).toContainText('985 €');
    await expect(page.getByRole('checkbox', { name: 'Loyer ou crédit' })).toBeChecked();
    // Change the rent, then finish.
    await page.getByRole('button', { name: /^Loyer ou crédit/ }).click();
    await page.getByRole('dialog').getByLabel('Montant').fill('850');
    await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
    await advanceToReview(page);
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const after = (await stored<StoredBudget>(page, 'budget'))!;
    expect(after.data.items.map((i) => i.id).sort()).toEqual(
      before.data.items.map((i) => i.id).sort(),
    );
    expect(after.data.checkpoints.map((c) => c.id)).toEqual([
      ...before.data.checkpoints.map((c) => c.id),
      'cp-start',
    ]);
    expect(after.data.checkpoints.at(-1)).toMatchObject({ date: '2026-11-28', amount: 150000 });
    expect(after.data.items.find((i) => i.id === 'rent')!.versions.map((v) => v.amount)).toEqual([
      80000, 85000,
    ]);
    expect(after.data.budget.currency.code).toBe('EUR');
    expect(await stored(page, 'draft')).toBeUndefined();
  });
});

test.describe('review findings', () => {
  const importDraft = {
    step: 'import',
    state: {
      items: [1, 2].map((n) => ({
        id: `imported-${n}`,
        label: `Poste importé ${n}`,
        category: 'imported',
        type: 'recurring',
        periodicity: 'monthly',
        start: '2026-11-01',
        versions: [{ effectiveFrom: '2026-11-01', amount: 1500 * n }],
      })),
      needsDay: ['imported-1', 'imported-2'],
    },
  };

  test('an import draft opens at the fixed charges and asks for each day', async ({ page }) => {
    await page.addInitScript((draft) => {
      localStorage.setItem('gigi:data:draft', JSON.stringify(draft));
    }, importDraft);
    await open(page, 'none', '/start', '&storage=local');
    await expect(page.locator('[data-screen="ResumeDraft"]')).toBeVisible();
    await page.getByRole('button', { name: /Reprendre à l’étape/ }).click();
    await expect(page.locator('[data-screen="OnboardingFixedCharges"]')).toBeVisible();
    await expect(page.getByText('15 € · Jour à choisir')).toBeVisible();
    await expect(page.getByText('30 € · Jour à choisir')).toBeVisible();
    await expect(next(page)).toBeDisabled();
    for (const label of ['Poste importé 1', 'Poste importé 2']) {
      await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
      await page.getByRole('dialog').getByRole('button', { name: '12', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
    }
    await expect(page.getByText('· Jour à choisir')).toHaveCount(0);
    await expect(next(page)).toBeEnabled();
    const draft = await stored<{ step: string; state: { charges: { needsDay?: boolean }[] } }>(
      page,
      'draft',
    );
    expect(draft!.step).toBe('fixed-charges');
    expect(draft!.state.charges.every((c) => !c.needsDay)).toBe(true);
  });

  test('"Je ne sais pas encore" discards a partial earlier balance and keeps the review open', async ({
    page,
  }) => {
    await open(page, 'onboarding-full', '/onboarding/provision', '&storage=local');
    await page.getByLabel('Solde à cette date').fill('abc');
    await page.getByRole('button', { name: 'Je ne sais pas encore' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    const { data } = (await stored<StoredBudget>(page, 'budget'))!;
    expect(data.checkpoints.map((c) => c.id)).toEqual(['cp-start']);
  });

  test('an amount above the cap is refused in the entry sheet', async ({ page }) => {
    await open(page, 'none', '/onboarding/fixed-charges');
    await page.getByRole('button', { name: '+ Ajouter un autre poste' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Libellé').fill('Énorme');
    await dialog.getByLabel('Montant').fill('9999999999999');
    await expect(dialog.getByRole('alert')).toHaveText('Ce montant est trop élevé.');
    await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await dialog.getByLabel('Montant').fill('50');
    await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
  });

  test('going back from the annual annex keeps a filled form', async ({ page }) => {
    await open(page, 'none', '/onboarding/annual', '&storage=local');
    await page.getByLabel('Libellé').fill('Travaux');
    await page.getByLabel('Montant').fill('900');
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    const draft = await stored<{ state: { annuals: { label: string }[] } }>(page, 'draft');
    expect(draft!.state.annuals).toMatchObject([{ label: 'Travaux' }]);
  });

  test('redoing the configuration after a finished one starts from the current data', async ({
    page,
  }) => {
    await open(page, 'onboarding-full', '/onboarding/review', '&storage=local');
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    await page.evaluate(() => (location.hash = '#/onboarding/balance'));
    await expect(page.locator('[data-screen="OnboardingBalance"]')).toBeVisible();
    await expect(page.getByLabel('Solde du compte')).toHaveValue('');
  });
});
