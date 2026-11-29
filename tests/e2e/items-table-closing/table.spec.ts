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
        await expect(page.getByRole('rowheader', { name })).toBeVisible();
      await expect(page.getByRole('rowheader', { name: /Total des dépenses/ })).toBeVisible();
      await expect(page.getByRole('rowheader', { name: /Reste à vivre/ })).toBeVisible();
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
  await expect(page.getByRole('button', { name: /^800\s€\s*, Réel/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^2.400\s€\s*, Réel/ }).first()).toBeVisible();
  const untracked = page.getByRole('row', { name: /Non suivies/ });
  await expect(untracked).toContainText(/990\s€/);
});

test('planned, actual and closed cells are told apart by text and not only by colour', async ({
  page,
}) => {
  await openScreen(page, '/table');
  await expect(page.getByRole('button', { name: /^800\s€\s*, Réel/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^800\s€\s*, Prévu/ }).first()).toBeVisible();
  const style = (name: RegExp) =>
    page
      .getByRole('button', { name })
      .first()
      .evaluate((el) => getComputedStyle(el).borderBottomStyle);
  expect(await style(/^800\s€\s*, Réel/)).toBe('solid');
  expect(await style(/^800\s€\s*, Prévu/)).toBe('dashed');
  // Close November: its column becomes "Clôturé", with a lock mark.
  await page.goto('/?seed=fiction#/closing/2026-11');
  await page.getByRole('button', { name: 'Clôturer novembre' }).click();
  await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
  await page.getByRole('button', { name: 'Retour au tableau' }).click();
  await expect(page.getByRole('columnheader').nth(1)).toContainText('Clôturé');
  await expect(page.getByRole('button', { name: /^800\s€\s*, Clôturé/ }).first()).toBeVisible();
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
  const cell = page.getByRole('button', { name: /^800\s€\s*, Prévu/ }).first();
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
  const rest = page.getByRole('row', { name: /Reste à vivre/ });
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
    .getByRole('row', { name: /Reste à vivre/ })
    .locator('td.neg')
    .first();
  await expect(cell.locator('.sr')).toContainText('moins');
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
