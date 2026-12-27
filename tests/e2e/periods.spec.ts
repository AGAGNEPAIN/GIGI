import { expect, test } from '@playwright/test';
import { livingNow, monthSummary, periodEnd, periodStart } from '../../src/engine';
import { salaryOn31Budget } from '../../src/ui/screens/home-checkpoint-simulate/seeds';
import { open, screen, stored } from './transfer-settings/helpers';

test.describe('budget periods: month starting on the 31st, salary on the 31st', () => {
  test('on 29 Nov, what is left is the balance of the day, until the salary of the 30th', async ({
    page,
  }) => {
    await open(page, '/home', { seed: 'salary-on-31', today: '2026-11-29' });
    const home = screen(page, 'Home');
    await expect(home).toContainText('Novembre 2026');
    await expect(home).toContainText('pour vivre jusqu’au salaire du 30 nov.');
    await expect(home).toContainText(/200\s€/);
  });

  test('on 30 Nov the salary is in: the period runs to 30 Dec, the day before the next one', async ({
    page,
  }) => {
    const d = salaryOn31Budget();
    expect([periodStart('2026-12', 31), periodEnd('2026-12', 31)]).toEqual([
      '2026-11-30',
      '2026-12-30',
    ]);
    expect(monthSummary(d, '2026-12').planned.income).toBe(270000);
    // 200 € + 2 700 € of salary − 985 € of charges.
    expect(livingNow(d, '2026-11-30')).toMatchObject({ left: 191500, until: '2026-12-30' });
    await open(page, '/home', { seed: 'salary-on-31', today: '2026-11-30' });
    await expect(screen(page, 'Home')).toContainText('Décembre 2026');
    await expect(screen(page, 'Home')).toContainText('jusqu’au salaire du 31 déc.');
    await expect(screen(page, 'Home')).toContainText(/1\s915\s€/);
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
  test('changing the day in Settings renames the month, not what is left until the pay', async ({
    page,
  }) => {
    await open(page, '/settings', { seed: 'fiction', today: '2026-11-28' });
    await page.getByRole('button', { name: /Jour de début de mois/ }).click();
    await page.locator('dialog[open]').getByRole('button', { name: '15', exact: true }).click();
    expect((await stored(page, 'budget')).data.budget.periodStartDay).toBe(15);
    await page.getByRole('button', { name: 'Accueil' }).click();
    const home = screen(page, 'Home');
    await expect(home).toContainText('Janvier 2027');
    await expect(home).toContainText(/2\s590\s€/);
    await expect(home).toContainText('jusqu’au salaire du 28 déc.');
  });
});
