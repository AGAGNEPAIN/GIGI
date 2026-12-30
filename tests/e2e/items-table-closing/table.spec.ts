import { expect, test } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  largeText,
  openScreen,
  type Scheme,
} from './helpers';

/** The table with its twelve months is the one of wide screens; phones have the list (table-phone.spec.ts). */
test.use({ viewport: { width: 800, height: 844 } });

for (const scheme of ['light', 'dark'] as Scheme[]) {
  test.describe(`monthly table, ${scheme}`, () => {
    test('renders the blocks, the calculation and the current tab, with no accessibility violation', async ({
      page,
    }) => {
      await openScreen(page, '/table', { scheme });
      await expect(page.getByRole('heading', { level: 1, name: 'Tableau' })).toBeVisible();
      for (const name of ['Charges', 'Revenus', '+ Revenus', '− Charges', '= Pour vivre'])
        await expect(page.getByRole('rowheader', { name, exact: true })).toBeVisible();
      // Day-to-day spending has no row: it is not planned.
      await expect(page.getByRole('rowheader', { name: /Courses|Carburant/ })).toHaveCount(0);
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

test('amounts come from the engine: rent 800, salary 2 400, 1 415 to live on', async ({ page }) => {
  await openScreen(page, '/table');
  await expect(page.getByRole('button', { name: /:\s800\s€, Réel$/ }).first()).toBeVisible();
  // The salary falls on the 28th, today: it is still planned.
  await expect(page.getByRole('button', { name: /:\s2.400\s€, Prévu$/ }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /= Pour vivre/ })).toContainText(/1\s415\s€/);
});

test('planned, actual and closed cells are told apart by text and not only by colour', async ({
  page,
}) => {
  await openScreen(page, '/table');
  await expect(page.getByRole('button', { name: /:\s800\s€, Réel$/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /:\s800\s€, Prévu$/ }).first()).toBeVisible();
  // A closed month shows as such, with a lock mark: October closed, seen from October.
  await openScreen(page, '/table', { seed: 'fiction-closed', today: '2026-10-20' });
  await expect(page.getByRole('columnheader').nth(1)).toContainText('Clôturé');
  await expect(page.getByRole('button', { name: /:\s800\s€, Clôturé$/ }).first()).toBeVisible();
});

test('a real amount typed ahead has a check mark among the forecasts, explained under the table', async ({
  page,
}) => {
  await openScreen(page, '/table');
  const row = page.getByRole('row', { name: /Électricité/ });
  await expect(row.locator('.check')).toHaveCount(0);
  await expect(page.locator('.legend')).toHaveCount(0);
  await row.getByRole('button').nth(1).click();
  await page.getByLabel('Montant réel').fill('104');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(row.getByRole('button', { name: /Décembre 2026 : 104\s€, Réel$/ })).toBeVisible();
  await expect(row.locator('.check')).toHaveCount(1);
  await expect(page.locator('.legend')).toContainText('Montant réel déjà saisi');
  await expectNoAxeViolation(page);
});

test('names stay in place, beside their amounts, while the months scroll; the months follow the page', async ({
  page,
}) => {
  await openScreen(page, '/table');
  const cut = await page
    .locator('th.rowlabel .name')
    .evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1).length);
  expect(cut).toBe(0);
  const name = (await page.locator('th.rowlabel').first().boundingBox())!;
  const amount = (await page.locator('.item .amount').first().boundingBox())!;
  expect(amount.x).toBeGreaterThanOrEqual(name.x + name.width);
  expect(amount.y).toBeGreaterThanOrEqual(name.y);
  expect(amount.y + amount.height).toBeLessThanOrEqual(name.y + name.height);

  const bar = page.locator('.months .track');
  await expect(bar).toBeHidden();
  await page.locator('.scroller').evaluate((el) => (el.scrollLeft = 200));
  expect(Math.round((await page.locator('th.rowlabel').first().boundingBox())!.x)).toBe(
    Math.round(name.x),
  );
  await page.setViewportSize({ width: 800, height: 600 });
  await page.locator('.content').evaluate((el) => (el.scrollTop = 400));
  await expect(bar).toBeVisible();
  // Each month of the bar is above its column, and its corner stays above the names.
  const right = async (selector: string) => {
    const box = (await page.locator(selector).nth(3).boundingBox())!;
    return Math.round(box.x + box.width);
  };
  await expect
    .poll(async () => Math.abs((await right('.track span')) - (await right('th.month'))))
    .toBeLessThanOrEqual(1);
  const corner = (await page.locator('.track i').boundingBox())!;
  expect(Math.abs(corner.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(corner.width - name.width)).toBeLessThanOrEqual(1);
  await expectNoAxeViolation(page);
});

for (const width of [560, 605, 1400])
  test(`the table goes from one edge of a ${width} px screen to the other`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await openScreen(page, '/table');
    const card = (await page.locator('.content > .card').boundingBox())!;
    expect([Math.round(card.x), Math.round(card.width)]).toEqual([0, width]);
    const table = (await page.locator('.scroller table').boundingBox())!;
    expect(Math.round(table.width)).toBeGreaterThanOrEqual(width);
    await expectNoSidewaysScroll(page);
    // The bar of the months that follows the page stays above the columns, even when they are stretched.
    await page.locator('.content').evaluate((el) => (el.scrollTop = 400));
    await expect(page.locator('.months .track')).toBeVisible();
    for (const i of [0, 3, 11]) {
      const label = (await page.locator('.track span').nth(i).boundingBox())!;
      const column = (await page.locator('th.month').nth(i).boundingBox())!;
      expect(Math.abs(label.x + label.width - column.x - column.width)).toBeLessThanOrEqual(1);
    }
  });

test('says that an amount can be edited, until one has been opened', async ({ page }) => {
  await openScreen(page, '/table');
  const hint = page.getByText('Touchez un montant pour le modifier.');
  await expect(hint).toBeVisible();
  await page
    .getByRole('button', { name: /:\s800\s€, Prévu$/ })
    .first()
    .click();
  await expect(page.locator('[data-screen="ItemForm"]')).toBeVisible();
  await openScreen(page, '/table');
  await expect(page.getByRole('heading', { level: 1, name: 'Tableau' })).toBeVisible();
  await expect(hint).toHaveCount(0);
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
  const rest = page.getByRole('row', { name: /= Pour vivre/ });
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
    .getByRole('row', { name: /= Pour vivre/ })
    .locator('td.neg')
    .first();
  await expect(cell.locator('.sr')).toContainText('moins');
});

test('the opening balance of the current month can be typed, changed and removed', async ({
  page,
}) => {
  await openScreen(page, '/table');
  const before = await page
    .getByRole('row', { name: /= Pour vivre/ })
    .getByRole('cell')
    .first()
    .innerText();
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
  // What is left follows the latest balance: the wrong opening shows as a gap, it does not change the figure.
  const rest = page
    .getByRole('row', { name: /= Pour vivre/ })
    .getByRole('cell')
    .first();
  await expect(rest).toHaveText(before);
  const gap = page.getByRole('row', { name: /Argent non expliqué|Dépenses du quotidien/ });
  await expect(gap.getByRole('cell').first()).toContainText(/\d+,\d\d\s€/);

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

test('no sideways overflow: pseudo-locale, 125 % text', async ({ page }) => {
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
  expect(groups).toBe(2);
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

test('savings have their own block and their own line in the calculation', async ({ page }) => {
  await openScreen(
    page,
    '/items/new/savings?label=Voyage&category=Épargne&amount=10000&date=2026-12-28',
  );
  await page.getByRole('button', { name: 'Ajouter ce poste' }).click();
  await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  await expect(page.getByRole('rowgroup').filter({ hasText: 'Épargne' }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /− Épargne/ })).toContainText(/100\s€/);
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
