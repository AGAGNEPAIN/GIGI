import { expect, test, type Locator } from '@playwright/test';
import { balanceAt, monthSummary, periodEnd, periodStart } from '../../src/engine';
import { fictionalBudget } from '../../src/demo/fiction';
import { salaryOn31Budget } from '../../src/ui/screens/home-checkpoint-simulate/seeds';
import { open, screen, stored } from './transfer-settings/helpers';

/** A regex for an amount X in whole euros, whatever the space between thousands. */
const euros = (minorUnits: number): RegExp => {
  const whole = String(Math.floor(minorUnits / 100)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    '[\\s\\u00a0\\u202f]?',
  );
  return new RegExp(`${whole}[\\s\\u00a0\\u202f]*€`);
};

const textOf = async (home: Locator) => (await home.innerText()).replace(/\s+/g, ' ');

test.describe('budget periods: month starting on the 31st, salary on the 31st', () => {
  test('on 29 Nov the end-of-period balance is the one before the salary', async ({ page }) => {
    await open(page, '/home', { seed: 'salary-on-31', today: '2026-11-29' });
    const home = screen(page, 'Home');
    await expect(home).toContainText('Novembre 2026');
    await expect(home).toContainText('à dépenser jusqu’au salaire du 30 nov.');
    await open(page, '/today', { seed: 'salary-on-31', today: '2026-11-29' });
    const today = screen(page, 'Today');
    await expect.poll(() => textOf(today)).toMatch(/Fin de mois.*€.* le 29 nov./);
    await expect(today).toContainText('200 €');
    await expect(today).not.toContainText('2 900');
    await expect.poll(() => textOf(today)).toMatch(/Fin de mois.*200 €.* le 29 nov\./);
  });

  test('on 30 Nov the next period (label 2026-12) runs to 30 Dec and holds the salary', async ({
    page,
  }) => {
    const d = salaryOn31Budget();
    expect([periodStart('2026-12', 31), periodEnd('2026-12', 31)]).toEqual([
      '2026-11-30',
      '2026-12-30',
    ]);
    expect(monthSummary(d, '2026-12').planned.income).toBe(270000);
    await open(page, '/home', { seed: 'salary-on-31', today: '2026-11-30' });
    await expect(screen(page, 'Home')).toContainText('Décembre 2026');
    await open(page, '/today', { seed: 'salary-on-31', today: '2026-11-30' });
    const today = screen(page, 'Today');
    await expect.poll(() => textOf(today)).toMatch(/Fin de mois.*€.* le 30 déc./);
    await expect(today).toContainText(euros(balanceAt(d, '2026-12-30')));
    // The salary of 30 Nov is in this period: the end-of-period balance is well above the 200 € of the day before.
    expect(balanceAt(d, '2026-12-30')).toBeGreaterThan(20000);
  });

  test('the table opens on the current period and the closing screen offers the previous one', async ({
    page,
  }) => {
    await open(page, '/table', { seed: 'salary-on-31', today: '2026-11-30' });
    await expect(screen(page, 'Table')).toBeVisible();
    await expect(screen(page, 'Table')).toContainText(/déc/i);
    // Today (30 Nov) is in period 2026-12, so the period offered for closing is 2026-11 (31 Oct to 29 Nov).
    await page.getByRole('button', { name: 'Clôturer' }).click();
    await expect(page).toHaveURL(/#\/closing\/2026-11$/);
    await expect(screen(page, 'Closing')).toContainText(/novembre/i);
  });
});

test.describe('budget periods: the month start day setting', () => {
  test('changing the day in Settings moves the end-of-month date and balance consistently', async ({
    page,
  }) => {
    const data = fictionalBudget();
    await open(page, '/home', { seed: 'fiction', today: '2026-11-28' });
    let home = screen(page, 'Home');
    await expect.poll(() => textOf(home)).toMatch(/Fin de mois.*€.* le 30 nov./);
    await expect(home).toContainText(euros(balanceAt(data, '2026-11-30')));

    await open(page, '/settings', { seed: 'fiction', today: '2026-11-28' });
    await page.getByRole('button', { name: /Jour de début de mois/ }).click();
    await page.locator('dialog[open]').getByRole('button', { name: '15', exact: true }).click();
    expect((await stored(page, 'budget')).data.budget.periodStartDay).toBe(15);

    // Month starting on the 15th: 28 Nov is in the period 15 Nov to 14 Dec, labelled December.
    const changed = { ...data, budget: { ...data.budget, periodStartDay: 15 } };
    await open(page, '/home', { seed: 'fiction', today: '2026-11-28' });
    home = screen(page, 'Home');
    await expect.poll(() => textOf(home)).toMatch(/Fin de mois.*€.* le 14 déc./);
    await expect(home).toContainText('Décembre 2026');
    await expect(home).toContainText(euros(balanceAt(changed, '2026-12-14')));
    expect(balanceAt(changed, '2026-12-14')).not.toBe(balanceAt(data, '2026-11-30'));
  });
});
