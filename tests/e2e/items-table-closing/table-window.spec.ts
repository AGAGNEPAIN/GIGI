import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  openScreen,
  type Scheme,
} from './helpers';

test.use({ viewport: { width: 800, height: 844 } });

const SEED = { seed: 'table-closed-years' };
const heads = (page: Page) => page.getByRole('columnheader');
const years = (page: Page) =>
  page.locator('tr.years td.year').evaluateAll((els) =>
    els.map((e) => ({
      year: (e.textContent ?? '').trim(),
      span: Number(e.getAttribute('colspan')),
    })),
  );

test('default view starts at the current month and shows its year once', async ({ page }) => {
  await openScreen(page, '/table', SEED);
  await expect(heads(page).nth(1)).toContainText('Févr.');
  await expect(heads(page).nth(1)).toContainText('En cours');
  expect(await years(page)).toEqual([
    { year: '2027', span: 11 },
    { year: '2028', span: 1 },
  ]);
  await expect(page.getByRole('button', { name: 'Mois en cours' })).toHaveCount(0);
});

test('the year is in the accessible name of each month column', async ({ page }) => {
  await openScreen(page, '/table?from=2026-12', SEED);
  await expect(page.getByRole('columnheader', { name: /^Décembre 2026/ })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /^Janvier 2027/ })).toBeVisible();
});

test('going back reveals the closed months with their badge and the years at the first column and at January', async ({
  page,
}) => {
  await openScreen(page, '/table', SEED);
  await page.getByRole('button', { name: 'Mois précédents' }).click();
  expect(page.url()).toContain('from=2026-08');
  await expect(heads(page).nth(1)).toContainText('Août');
  expect(await years(page)).toEqual([
    { year: '2026', span: 5 },
    { year: '2027', span: 7 },
  ]);
  const closed = page.getByRole('columnheader', { name: /Clôturé/ });
  await expect(closed).toHaveCount(4);
  await expect(closed.first()).toContainText('Oct.');
  await expect(closed.last()).toContainText('Janv.');
  await expect(page.getByRole('columnheader', { name: /^Août 2026/ })).toContainText('Réel');
  await expect(page.getByRole('button', { name: /Loyer.*Décembre 2026.*Clôturé$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Loyer.*Janvier 2027.*Clôturé$/ })).toBeVisible();
  await expect(page.getByTestId('table-range')).toContainText('août 2026');
});

test('a closed cell still opens the item for its month', async ({ page }) => {
  await openScreen(page, '/table?from=2026-10', SEED);
  await page.getByRole('button', { name: /Loyer.*Novembre 2026.*Clôturé$/ }).click();
  await expect(page.locator('[data-screen="ItemForm"]')).toBeVisible();
  expect(page.url()).toContain('#/items/rent?month=2026-11');
});

test('?from is validated and clamped to the budget start and a year ahead', async ({ page }) => {
  await openScreen(page, '/table?from=2020-03', SEED);
  await expect(heads(page).nth(1)).toContainText('Janv.');
  await expect(page.getByTestId('table-range')).toContainText('janv. 2026');
  await expect(page.getByRole('button', { name: 'Mois précédents' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await openScreen(page, '/table?from=2035-01', SEED);
  await expect(heads(page).nth(1)).toContainText('Févr.');
  await expect(page.getByRole('button', { name: 'Mois suivants' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await openScreen(page, '/table?from=banana', SEED);
  await expect(heads(page).nth(1)).toContainText('En cours');
});

test('"Mois en cours" brings the window back', async ({ page }) => {
  await openScreen(page, '/table?from=2026-09', SEED);
  await page.getByRole('button', { name: 'Mois en cours' }).click();
  await expect(heads(page).nth(1)).toContainText('Févr.');
  await expect(heads(page).nth(1)).toContainText('En cours');
  await expect(page.getByRole('button', { name: 'Mois en cours' })).toHaveCount(0);
  expect(page.url()).not.toContain('from=');
});

test('forward moves the window and the controls work with the keyboard', async ({ page }) => {
  await openScreen(page, '/table', SEED);
  const next = page.getByRole('button', { name: 'Mois suivants' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(heads(page).nth(1)).toContainText('Août');
  expect(page.url()).toContain('from=2027-08');
  await expect(next).toBeFocused();
  const prev = page.getByRole('button', { name: 'Mois précédents' });
  await prev.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(heads(page).nth(1)).toContainText('Août 2026');
  await expect(prev).toBeFocused();
});

test('the year label stays visible at the left of its months while scrolling', async ({ page }) => {
  await openScreen(page, '/table', SEED);
  const label = page.locator('tr.years td.year[data-year="2027"] .yearlabel');
  await page.locator('.scroller').evaluate((el) => (el.scrollLeft = 250));
  const box = await label.boundingBox();
  const first = await page.getByRole('columnheader', { name: 'Poste' }).boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(first!.x + first!.width - 1);
});

for (const scheme of ['light', 'dark'] as Scheme[]) {
  test(`window with closed months and years, ${scheme}: axe, targets, no sideways scroll`, async ({
    page,
  }) => {
    await openScreen(page, '/table?from=2026-09', { ...SEED, scheme });
    await expectNoAxeViolation(page);
    await expectTargetsBigEnough(page);
    await expectNoSidewaysScroll(page);
    await page.screenshot({ path: `test-results/table-window-${scheme}.png` });
  });
}

test('pseudo-locale does not overflow', async ({ page }) => {
  await openScreen(page, '/table?from=2026-09', { ...SEED, lang: 'xx' });
  await expectNoSidewaysScroll(page);
  await expectTargetsBigEnough(page);
});

test('a form opened from another window comes back to it, once', async ({ page }) => {
  await openScreen(page, '/table?from=2027-04', SEED);
  await page.getByRole('button', { name: /Loyer.*Mai 2027/ }).click();
  await expect(page.locator('[data-screen="ItemForm"]')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  await expect(heads(page).nth(1)).toContainText('Avr.');
  await expect(page).toHaveURL(/#\/table\?from=2027-04$/);
  await page.getByRole('button', { name: 'Accueil' }).click();
  await page.getByRole('button', { name: 'Tableau' }).click();
  await expect(heads(page).nth(1)).toContainText('Févr.');
});
