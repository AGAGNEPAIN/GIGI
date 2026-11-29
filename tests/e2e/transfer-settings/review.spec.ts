import { expect, test } from '@playwright/test';
import { open, screen, stored } from './helpers';

test.describe('review fixes', () => {
  test('two switches pressed at once leave every event once in the budget, flags consistent', async ({
    page,
  }) => {
    await open(page, '/settings/events');
    const all = async () =>
      (await stored(page, 'budget')).data.events.map((e: { id: string }) => e.id).sort();
    const before = await all();
    await Promise.all([
      page.getByRole('switch', { name: 'Activer Déménagement' }).click(),
      page.getByRole('switch', { name: 'Activer Voyage d’été' }).click(),
    ]);
    // A press during a write is ignored (the switches are disabled while it runs): wait until it is over.
    await expect(page.getByRole('switch').first()).toBeEnabled();
    const after = await all();
    expect(after).toEqual(before);
    expect(new Set(after).size).toBe(after.length);
  });

  test('an impossible date in the address falls back to today', async ({ page }) => {
    await open(page, '/settings/events/new?name=Test&date=2026-13-45&items=new-rent');
    await expect(page.getByRole('button', { name: /^Date/ })).toContainText('28 nov. 2026');
  });

  test('importing into a budget puts the charges on the 1st and says so on the last screen', async ({
    page,
  }) => {
    await open(page, '/import/anomalies?demo=sample', { seed: 'fiction' });
    await expect(page.locator('li[data-kind="in-budget"]').first()).toContainText('Déjà présent');
    await page.getByRole('button', { name: 'Importer les 11 postes' }).click();
    await expect(screen(page, 'ImportDone')).toBeVisible();
    await expect(page.getByText('placées le 1er du mois')).toBeVisible();
    const items = (await stored(page, 'budget')).data.items.filter((p: { id: string }) =>
      p.id.startsWith('imported-'),
    );
    expect(items).toHaveLength(11);
    expect(items.every((p: { dayOfMonth: number }) => p.dayOfMonth === 1)).toBe(true);
    await page.getByRole('button', { name: 'Continuer la configuration' }).click();
    await expect(page).toHaveURL(/#\/table$/);
  });

  test('leaving the import forgets the file', async ({ page }) => {
    await open(page, '/import/columns?demo=sample');
    await expect(screen(page, 'ImportColumns')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/settings'));
    await expect(screen(page, 'Settings')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/import/file'));
    await expect(screen(page, 'ImportFile')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  });

  test('backups include scenarios and switched-off events: no note says otherwise', async ({
    page,
  }) => {
    await open(page, '/restore?demo=valid');
    await expect(page.getByText('Les deux dernières copies sont gardées')).toBeVisible();
    await expect(page.getByText('ne sont pas inclus')).toHaveCount(0);
    await open(page, '/settings');
    await expect(page.getByText('ne sont pas inclus')).toHaveCount(0);
  });

  test('a restored budget only has scenarios and events that point at its own items', async ({
    page,
  }) => {
    await open(page, '/restore?demo=valid');
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const { data } = await stored(page, 'budget');
    const ids = new Set(data.items.map((p: { id: string }) => p.id));
    for (const s of data.scenarios)
      for (const id of [...s.remove, ...s.changes.map((c: { itemId: string }) => c.itemId)])
        expect(ids.has(id)).toBe(true);
    for (const e of data.events)
      for (const id of [...e.activates, ...e.stops]) expect(ids.has(id)).toBe(true);
  });
});
