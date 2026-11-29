import { expect, test } from '@playwright/test';
import { open, screen, stored } from './helpers';

test.describe('review fixes', () => {
  test('two switches pressed at once leave every event in exactly one list', async ({ page }) => {
    await open(page, '/settings/events');
    const all = async () => {
      const budget = (await stored(page, 'budget')).data.events.map((e: { id: string }) => e.id);
      const parked = (await stored(page, 'settings')).disabledEvents.map(
        (e: { id: string }) => e.id,
      );
      return { budget, parked, both: [...budget, ...parked].sort() };
    };
    const before = (await all()).both;
    await Promise.all([
      page.getByRole('switch', { name: 'Activer Déménagement' }).click(),
      page.getByRole('switch', { name: 'Activer Voyage d’été' }).click(),
    ]);
    // A press during a write is ignored (the switches are disabled while it runs): wait until it is over.
    await expect(page.getByRole('switch').first()).toBeEnabled();
    const after = await all();
    expect(after.both).toEqual(before);
    expect(new Set(after.both).size).toBe(after.both.length);
  });

  test('switching on an event whose items were all deleted is refused with a message', async ({
    page,
  }) => {
    await open(page, '/settings/events');
    await page.evaluate(() => {
      const key = 'gigi:data:settings';
      const s = JSON.parse(localStorage.getItem(key)!);
      s.disabledEvents[0].activates = ['gone'];
      s.disabledEvents[0].stops = ['gone-too'];
      localStorage.setItem(key, JSON.stringify(s));
    });
    await page.reload();
    const sw = page.getByRole('switch', { name: 'Activer Voyage d’été' });
    await sw.click();
    await expect(page.getByRole('alert')).toContainText('ne concerne plus aucun poste');
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    expect((await stored(page, 'budget')).data.events.map((e: { id: string }) => e.id)).toEqual([
      'moving',
      'childcare-event',
    ]);
  });

  test('switching on an event drops the items deleted since', async ({ page }) => {
    await open(page, '/settings/events');
    await page.evaluate(() => {
      const key = 'gigi:data:settings';
      const s = JSON.parse(localStorage.getItem(key)!);
      s.disabledEvents[0].activates.push('gone');
      localStorage.setItem(key, JSON.stringify(s));
    });
    await page.reload();
    await page.getByRole('switch', { name: 'Activer Voyage d’été' }).click();
    await expect(page.getByRole('switch', { name: 'Activer Voyage d’été' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const trip = (await stored(page, 'budget')).data.events.find(
      (e: { id: string }) => e.id === 'summer-trip',
    );
    expect([...trip.activates, ...trip.stops]).not.toContain('gone');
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

  test('backups say that scenarios and switched-off events are not included', async ({ page }) => {
    await open(page, '/restore?demo=valid');
    await expect(page.getByText('ne sont pas inclus dans les sauvegardes')).toBeVisible();
    await expect(page.getByText('Une seule copie est gardée')).toBeVisible();
    await open(page, '/settings');
    await expect(page.getByText('ne sont pas inclus dans les sauvegardes')).toBeVisible();
  });

  test('restoring a backup drops the scenarios and parked events of items it does not have', async ({
    page,
  }) => {
    await open(page, '/restore?demo=valid');
    await page.getByRole('button', { name: 'Restaurer mes données' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const settings = await stored(page, 'settings');
    const ids = new Set((await stored(page, 'budget')).data.items.map((p: { id: string }) => p.id));
    for (const s of settings.scenarios ?? [])
      for (const id of s.remove) expect(ids.has(id)).toBe(true);
    for (const e of settings.disabledEvents ?? [])
      for (const id of [...e.activates, ...e.stops]) expect(ids.has(id)).toBe(true);
  });
});
