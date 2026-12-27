import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** A budget where the usual deposit would lead to an overdraft before the pay day. */
const schedule = (
  id: string,
  label: string,
  day: number,
  amount: number,
  start = '2027-01-01',
) => ({
  id,
  label,
  periodicity: 'monthly',
  dayOfMonth: day,
  start,
  versions: [{ effectiveFrom: start, amount }],
});
const budget = {
  budget: {
    currency: { code: 'EUR', exponent: 2 },
    startMonth: '2026-12',
    periodStartDay: 1,
    minBalance: 0,
    overdraft: 0,
    provisionEnabled: true,
    untrackedMonthly: 100000,
  },
  incomes: [{ ...schedule('salary', 'Salaire', 29, 274000), type: 'base' }],
  items: [
    { ...schedule('charges', 'Charges', 2, 82000), category: 'Logement', type: 'recurring' },
    {
      ...schedule('put-aside', 'Livret', 1, 110000, '2027-02-01'),
      category: 'Épargne',
      type: 'savings',
    },
  ],
  checkpoints: [{ id: 'first', date: '2026-12-26', amount: 200000 }],
  closedMonths: [],
  events: [],
  actuals: [],
  scenarios: [],
};

async function open(page: Page, path: string) {
  await page.goto('/?storage=local&today=2026-12-26#/start');
  await page.evaluate(
    (data) => localStorage.setItem('gigi:data:budget', JSON.stringify({ schemaVersion: 1, data })),
    budget,
  );
  await page.goto('about:blank');
  await page.goto(`/?storage=local&today=2026-12-26#${path}`);
}

test('the home screen shows what can be put aside, and no month is at risk', async ({ page }) => {
  await open(page, '/home');
  const home = page.locator('[data-screen="Home"]');
  await expect(home).toContainText('Aucun mois à risque');
  await expect(home.locator('[data-savings="lowered"]')).toContainText(/Au lieu de 1.100/);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test('switching the adjustment off brings the overdraft back, and is remembered', async ({
  page,
}) => {
  await open(page, '/items/put-aside');
  const toggle = page.getByRole('switch', { name: 'Montant ajustable' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Montant par défaut')).toHaveValue(/^1.?100$/);
  await toggle.click();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('[data-screen="Home"]')).toContainText('Mois à risque');
  await expect(page.locator('[data-savings]')).toHaveCount(0);
});
