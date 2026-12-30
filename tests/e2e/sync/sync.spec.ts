import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { open, screen, stored } from '../transfer-settings/helpers';

const sheet = (page: Page) => page.locator('dialog[open]');
const row = (page: Page) => page.getByRole('button', { name: /Mes appareils/ });
const online = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem('fake-cloud:document');
    if (!raw) return undefined;
    const { text, revision } = JSON.parse(raw);
    return { revision, minBalance: JSON.parse(text).data.budget.minBalance as number };
  });
/** Another device saves the budget with this minimum balance. */
const changeElsewhere = (page: Page, minBalance: number) =>
  page.evaluate((amount) => {
    const doc = JSON.parse(localStorage.getItem('fake-cloud:document')!);
    const budget = JSON.parse(doc.text);
    budget.data.budget.minBalance = amount;
    const next = {
      text: JSON.stringify(budget),
      revision: doc.revision + 1,
      savedAt: '2026-11-28T09:00:00.000Z',
    };
    localStorage.setItem('fake-cloud:document', JSON.stringify(next));
  }, minBalance);
const changeHere = (page: Page, minBalance: number) =>
  page.evaluate((amount) => {
    const budget = JSON.parse(localStorage.getItem('gigi:data:budget')!);
    budget.data.budget.minBalance = amount;
    localStorage.setItem('gigi:data:budget', JSON.stringify(budget));
  }, minBalance);

async function switchOn(page: Page): Promise<void> {
  await open(page, '/settings', { seed: 'fiction' });
  await expect(row(page)).toContainText('Désactivée');
  await row(page).click();
  await sheet(page).getByRole('button', { name: 'Se connecter avec Google' }).click();
  await expect(sheet(page).getByRole('status')).toContainText('À jour');
}

test.describe('sync', () => {
  test('signing in sends the budget; a change then follows by itself', async ({ page }) => {
    await switchOn(page);
    expect(await online(page)).toEqual({ revision: 1, minBalance: 0 });
    expect((await new AxeBuilder({ page }).include('dialog[open]').analyze()).violations).toEqual(
      [],
    );
    await sheet(page).getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: /Début du mois/ }).click();
    await sheet(page).getByRole('button', { name: '5', exact: true }).click();
    await expect.poll(async () => (await online(page))?.revision).toBe(2);
    await expect(row(page)).toContainText('À jour');
  });

  test('a change made elsewhere arrives when the app opens', async ({ page }) => {
    await switchOn(page);
    await changeElsewhere(page, 12300);
    await page.reload();
    await expect(page.getByRole('button', { name: /Solde minimum/ })).toContainText('123 €');
  });

  test('changes on both sides: the home screen asks which budget to keep', async ({ page }) => {
    await switchOn(page);
    await changeElsewhere(page, 12300);
    await changeHere(page, 45600);
    await open(page, '/home', { seed: 'fiction' });
    await page.getByRole('button', { name: 'Choisir' }).click();
    await expect(sheet(page)).toContainText('deux budgets différents');
    expect((await new AxeBuilder({ page }).include('dialog[open]').analyze()).violations).toEqual(
      [],
    );
    await sheet(page).getByRole('button', { name: 'Garder celui de cet appareil' }).click();
    await expect(sheet(page).getByRole('status')).toContainText('À jour');
    expect(await online(page)).toEqual({ revision: 3, minBalance: 45600 });
  });

  test('a new device finds the budget from the welcome screen', async ({ page }) => {
    await switchOn(page);
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage))
        if (key.startsWith('gigi:')) localStorage.removeItem(key);
    });
    await open(page, '/start', { seed: 'none' });
    await page.getByRole('button', { name: 'Retrouver mon budget en ligne' }).click();
    await sheet(page).getByRole('button', { name: 'Se connecter avec Google' }).click();
    await expect(screen(page, 'Home')).toBeVisible();
    expect(await stored(page, 'budget')).toBeDefined();
  });

  test('without network the change waits, and says so', async ({ page }) => {
    await switchOn(page);
    await page.evaluate(() => localStorage.setItem('fake-cloud:failure', 'offline'));
    await page.reload();
    await expect(row(page)).toContainText('En attente du réseau');
    await page.evaluate(() => {
      localStorage.removeItem('fake-cloud:failure');
      window.dispatchEvent(new Event('online'));
    });
    await expect(row(page)).toContainText('À jour');
  });

  test('an account without access switches nothing on', async ({ page }) => {
    await open(page, '/settings', { seed: 'fiction' });
    await page.evaluate(() => localStorage.setItem('fake-cloud:failure', 'denied'));
    await row(page).click();
    await sheet(page).getByRole('button', { name: 'Se connecter avec Google' }).click();
    await expect(sheet(page).getByRole('alert')).toContainText('n’a pas accès');
    expect(await stored(page, 'sync')).toBeUndefined();
  });

  test('deleting the online copy, or stopping, leaves the budget here', async ({ page }) => {
    await switchOn(page);
    await sheet(page).getByRole('button', { name: 'Supprimer la copie en ligne' }).click();
    await sheet(page).getByRole('button', { name: 'Supprimer la copie', exact: true }).click();
    await expect(sheet(page)).toContainText('rien ne quitte cet appareil');
    expect(await online(page)).toBeUndefined();
    expect(await stored(page, 'sync')).toBeUndefined();
    expect(await stored(page, 'budget')).toBeDefined();
  });
});
