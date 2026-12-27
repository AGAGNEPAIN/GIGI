import { expect, test } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  largeText,
  openScreen,
  type Scheme,
} from './helpers';

for (const scheme of ['light', 'dark'] as Scheme[]) {
  test.describe(`monthly table, ${scheme}`, () => {
    test('renders the three blocks, the totals and the current tab, with no accessibility violation', async ({
      page,
    }) => {
      await openScreen(page, '/table', { scheme });
      await expect(page.getByRole('heading', { level: 1, name: 'Tableau' })).toBeVisible();
      for (const name of ['Prélèvements', 'Dépenses courantes', 'Revenus'])
        await expect(page.getByRole('rowheader', { name, exact: true })).toBeVisible();
      await expect(page.getByRole('rowheader', { name: /Total des dépenses/ })).toBeVisible();
      await expect(page.getByRole('rowheader', { name: /Solde en fin de mois/ })).toBeVisible();
      await expect(page.getByRole('rowheader', { name: /Non suivies/ })).toContainText(
        'estimation',
      );
      await expect(page.getByRole('button', { name: 'Tableau' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expectNoAxeViolation(page);
    });

    test('every touch target is at least 44 px', async ({ page }) => {
      await openScreen(page, '/table', { scheme });
      await expectTargetsBigEnough(page);
    });
  });
}

test('current month first, with "En cours", then planned months', async ({ page }) => {
  await openScreen(page, '/table');
  const heads = page.getByRole('columnheader');
  await expect(heads.nth(1)).toContainText('Nov.');
  await expect(heads.nth(1)).toContainText('En cours');
  await expect(heads.nth(2)).toContainText('Déc.');
  await expect(heads.nth(2)).toContainText('Prévu');
});

test('amounts come from the engine: rent 800, salary 2 400, untracked 990 in November', async ({
  page,
}) => {
  await openScreen(page, '/table');
  await expect(page.getByRole('button', { name: /:\s800\s€, Réel$/ }).first()).toBeVisible();
  // The salary falls on the 28th, today: it is still planned.
  await expect(page.getByRole('button', { name: /:\s2.400\s€, Prévu$/ }).first()).toBeVisible();
  const untracked = page.getByRole('row', { name: /Non suivies/ });
  await expect(untracked).toContainText(/990\s€/);
});

test('planned, actual and closed cells are told apart by text and not only by colour', async ({
  page,
}) => {
  await openScreen(page, '/table');
  await expect(page.getByRole('button', { name: /:\s800\s€, Réel$/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /:\s800\s€, Prévu$/ }).first()).toBeVisible();
  const style = (name: RegExp) =>
    page
      .getByRole('button', { name })
      .first()
      .evaluate((el) => getComputedStyle(el.querySelector('.bar')!).borderTopStyle);
  expect(await style(/:\s800\s€, Réel$/)).toBe('solid');
  expect(await style(/:\s800\s€, Prévu$/)).toBe('dotted');
  // A closed month shows as such, with a lock mark: October closed, seen from October.
  await openScreen(page, '/table', { seed: 'fiction-closed', today: '2026-10-20' });
  await expect(page.getByRole('columnheader').nth(1)).toContainText('Clôturé');
  await expect(page.getByRole('button', { name: /:\s800\s€, Clôturé$/ }).first()).toBeVisible();
});

test('names are written in full, stay in place while the months scroll, and the months follow the page', async ({
  page,
}) => {
  await openScreen(page, '/table');
  const cut = await page
    .locator('th.rowlabel .name')
    .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).length);
  expect(cut).toBe(0);
  const name = page.locator('th.rowlabel .name').first();
  const before = await name.boundingBox();
  const amount = page.locator('td.num .amount').first();
  expect((await amount.boundingBox())!.y).toBeGreaterThanOrEqual(before!.y + before!.height);

  const bar = page.locator('.months .track');
  await expect(bar).toBeHidden();
  await page.locator('.scroller').evaluate((el) => (el.scrollLeft = 200));
  expect(Math.round((await name.boundingBox())!.x)).toBe(Math.round(before!.x));
  await page.locator('.content').evaluate((el) => (el.scrollTop = 400));
  await expect(bar).toBeVisible();
  // Each month of the bar is above its column.
  const right = async (selector: string) => {
    const box = (await page.locator(selector).nth(3).boundingBox())!;
    return Math.round(box.x + box.width);
  };
  await expect
    .poll(async () => Math.abs((await right('.track span')) - (await right('th.month'))))
    .toBeLessThanOrEqual(1);
  await expectNoAxeViolation(page);
});

test('horizontal scroll keeps the first column in place (sticky)', async ({ page }) => {
  await openScreen(page, '/table');
  const header = page.getByRole('columnheader', { name: 'Poste' });
  const before = await header.boundingBox();
  const scroller = page.locator('.scroller');
  expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await scroller.evaluate((el) => (el.scrollLeft = 200));
  const after = await header.boundingBox();
  expect(Math.round(after!.x)).toBe(Math.round(before!.x));
  // The 12 months are all there.
  expect(await page.getByRole('columnheader').count()).toBe(13);
});

test('cells are buttons reachable with the keyboard and open the item for that month', async ({
  page,
}) => {
  await openScreen(page, '/table');
  const cell = page.getByRole('button', { name: /:\s800\s€, Prévu$/ }).first();
  await cell.focus();
  await expect(cell).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-screen="ItemForm"]')).toBeVisible();
  expect(page.url()).toContain('#/items/rent?month=2026-12');
  await expect(page.getByLabel('Libellé')).toHaveValue('Loyer ou crédit');
});

test('the buttons lead to the new item and to the closing of the month before', async ({
  page,
}) => {
  await openScreen(page, '/table');
  await page.getByRole('button', { name: 'Ajouter un poste' }).click();
  await expect(page.locator('[data-screen="NewItem"]')).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Clôturer' }).click();
  await expect(page.locator('[data-screen="Closing"]')).toBeVisible();
  expect(page.url()).toContain('#/closing/2026-10');
});

test('a negative month shows a minus sign and a warning mark, not only a colour', async ({
  page,
}) => {
  await openScreen(
    page,
    '/items/new/one-off?label=Voiture&category=Transport&amount=999900&date=2026-12-12',
  );
  await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
  await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  const rest = page.getByRole('row', { name: /Solde en fin de mois/ });
  await expect(rest.locator('td.neg')).toHaveCount(await rest.locator('td.neg').count());
  expect(await rest.locator('td.neg').count()).toBeGreaterThan(0);
  const cell = rest.locator('td.neg').first();
  await expect(cell).toContainText('−');
  await expect(cell.locator('svg')).toBeVisible();
  await expectNoAxeViolation(page);
});

test('a negative amount is read as "moins" by screen readers', async ({ page }) => {
  await openScreen(
    page,
    '/items/new/one-off?label=Voiture&category=Transport&amount=999900&date=2026-12-12',
  );
  await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
  const cell = page
    .getByRole('row', { name: /Solde en fin de mois/ })
    .locator('td.neg')
    .first();
  await expect(cell.locator('.sr')).toContainText('moins');
});

test('the opening balance of the current month can be typed, changed and removed', async ({
  page,
}) => {
  await openScreen(page, '/table');
  const row = page.getByRole('row', { name: /Solde au début du mois/ });
  // Only the current month has started: the next openings are computed.
  await expect(row.getByRole('button')).toHaveCount(1);
  const cell = row.getByRole('button');
  await expect(cell).toContainText('estimé');
  await cell.click();
  const sheet = page.getByRole('dialog', { name: 'Solde au début du mois' });
  const field = sheet.getByLabel('Solde du compte le 31 octobre au soir');
  await expect(field).not.toHaveValue('');
  await expectNoAxeViolation(page);
  await expectTargetsBigEnough(page);
  await field.fill('');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(sheet.getByRole('alert')).toContainText('Saisissez le solde');
  await field.fill('1892,45');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(sheet).toBeHidden();
  await expect(cell).toContainText(/1\s892,45\s€/);
  await expect(cell).toContainText('saisi');
  await expectNoAxeViolation(page);

  // Negative, with the switch.
  await cell.click();
  await field.fill('50');
  await sheet.getByRole('switch', { name: 'Compte à découvert' }).click();
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(cell).toContainText(/−\s?50\s€/);

  await cell.click();
  await sheet.getByRole('button', { name: /Revenir à l.estimation/ }).click();
  await expect(cell).toContainText('estimé');
});

test('no sideways overflow: 390 px, pseudo-locale, 125 % text', async ({ page }) => {
  await openScreen(page, '/table');
  await expectNoSidewaysScroll(page);
  await openScreen(page, '/table', { lang: 'xx' });
  await expectNoSidewaysScroll(page);
  await largeText(page);
  await expectNoSidewaysScroll(page);
  // The first column stays readable at 125 %: names are not cut off.
  const cut = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>('th.rowlabel .name')].filter(
        (el) => el.scrollWidth > el.clientWidth + 1,
      ).length,
  );
  expect(cut).toBe(0);
  await expectTargetsBigEnough(page);
});

test('each cell has a complete accessible name: item, month, amount, status', async ({ page }) => {
  await openScreen(page, '/table');
  await expect(
    page.getByRole('button', { name: /^Loyer ou crédit, Novembre 2026 : 800\s€, Réel$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Loyer ou crédit, Décembre 2026 : 800\s€, Prévu$/ }),
  ).toBeVisible();
});

test('every block is its own row group with a header', async ({ page }) => {
  await openScreen(page, '/table');
  const groups = await page.locator('tbody').count();
  expect(groups).toBe(3);
  for (let i = 0; i < groups; i++)
    await expect(page.locator('tbody').nth(i).locator('th[scope="rowgroup"]')).toHaveCount(1);
});

test('items with no occurrence in the 12 months stay reachable below the table', async ({
  page,
}) => {
  await openScreen(
    page,
    '/items/new/one-off?label=Cadeau passé&category=Autre&amount=5000&date=2026-03-10',
  );
  await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
  await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Postes sans montant sur ces 12 mois' }),
  ).toBeVisible();
  await page
    .locator('.unlisted')
    .getByRole('button', { name: /Cadeau passé/ })
    .click();
  await expect(page.locator('[data-screen="ItemForm"]')).toBeVisible();
  await expect(page.getByLabel('Libellé')).toHaveValue('Cadeau passé');
});

test('there is no section for unlisted items when every item has a row', async ({ page }) => {
  await openScreen(page, '/table');
  await expect(page.locator('.unlisted')).toHaveCount(0);
});

test('savings have their own block, and the total says it leaves them out', async ({ page }) => {
  await openScreen(
    page,
    '/items/new/savings?label=Voyage&category=Épargne&amount=10000&date=2026-12-28',
  );
  await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
  await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  await expect(page.getByRole('rowgroup').filter({ hasText: 'Épargne' }).first()).toBeVisible();
  await expect(page.getByText('Le total des dépenses ne comprend pas l’épargne.')).toBeVisible();
  await expectNoAxeViolation(page);
});

test('long labels and large amounts: no amount runs out of its column, a label shows two lines at most', async ({
  page,
}) => {
  await openScreen(page, '/table', { seed: 'table-long' });
  const measured = await page.evaluate(() => {
    const overflowing = [...document.querySelectorAll<HTMLElement>('td.num')].filter((td) => {
      const amount = td.querySelector<HTMLElement>('.amount');
      return amount ? amount.getBoundingClientRect().left < td.getBoundingClientRect().left : false;
    }).length;
    const tall = [...document.querySelectorAll<HTMLElement>('th.rowlabel .name')].filter(
      (el) => el.clientHeight > 2 * parseFloat(getComputedStyle(el).lineHeight) + 1,
    ).length;
    return { overflowing, tall };
  });
  expect(measured).toEqual({ overflowing: 0, tall: 0 });
  // The cut label keeps its full text for the pointer and for screen readers.
  await expect(page.locator('th.rowlabel .name[title*="copropriété"]')).toHaveCount(1);
});

test('an income opened from the table leads back to the table: save, cancel and delete', async ({
  page,
}) => {
  await openScreen(page, '/table');
  const table = page.locator('[data-screen="Table"]');
  const form = page.locator('[data-screen="IncomeForm"]');
  const salary = page.getByRole('row', { name: /Salaire/ });
  for (const name of ['Enregistrer', 'Annuler']) {
    await salary.getByRole('button').first().click();
    await expect(form).toBeVisible();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(table).toBeVisible();
  }
  await salary.getByRole('button').first().click();
  await page.getByRole('button', { name: /Supprimer/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Supprimer/ })
    .click();
  await expect(table).toBeVisible();
  await expect(salary).toHaveCount(0);
});
