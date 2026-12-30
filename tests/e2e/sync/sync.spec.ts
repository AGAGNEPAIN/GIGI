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

  const forgetDevice = (page: Page) =>
    page.evaluate(() => {
      for (const key of Object.keys(localStorage))
        if (key.startsWith('gigi:')) localStorage.removeItem(key);
    });

  test('a new device: signing in brings the budget straight away', async ({ page }) => {
    await switchOn(page);
    await forgetDevice(page);
    await page.goto('/?seed=none&storage=local#/');
    await page.reload();
    await expect(screen(page, 'SignIn')).toBeVisible();
    await page.getByRole('button', { name: 'Se connecter avec Google' }).click();
    await expect(screen(page, 'Home')).toBeVisible();
    expect(await stored(page, 'budget')).toBeDefined();
  });

  test('an account without a budget goes on to create one', async ({ page }) => {
    await open(page, '/signin', { seed: 'none' });
    await page.getByRole('button', { name: 'Se connecter avec Google' }).click();
    await expect(screen(page, 'Welcome')).toBeVisible();
    await expect(page.getByText('Vos données restent sur ce téléphone')).toHaveCount(0);
  });

  test('going on without an account sends nothing; signing in stays one tap away', async ({
    page,
  }) => {
    await open(page, '/signin', { seed: 'none' });
    await page.getByRole('button', { name: 'Continuer sans compte' }).click();
    await expect(screen(page, 'Welcome')).toBeVisible();
    expect(await stored(page, 'sync')).toBeUndefined();
    await page.getByRole('button', { name: 'Se connecter avec Google' }).click();
    await expect(screen(page, 'SignIn')).toBeVisible();
  });

  test('a refused account is told so on the sign-in screen', async ({ page }) => {
    await open(page, '/signin', { seed: 'none' });
    await page.evaluate(() => localStorage.setItem('fake-cloud:failure', 'denied'));
    await page.getByRole('button', { name: 'Se connecter avec Google' }).click();
    await expect(page.getByRole('alert')).toContainText('réservée à quelques comptes');
    await expect(page.getByRole('button', { name: 'Continuer sans compte' })).toBeVisible();
  });

  for (const [path, name] of [
    ['/signin', 'SignIn'],
    ['/privacy', 'Privacy'],
  ] as const)
    for (const scheme of ['light', 'dark'] as const)
      test(`${name} is accessible and fits a small phone (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await page.setViewportSize({ width: 320, height: 640 });
        await open(page, path, { seed: 'none' });
        await expect(screen(page, name)).toBeVisible();
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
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
    await expect(sheet(page).getByRole('alert')).toContainText('réservée à quelques comptes');
    expect(await stored(page, 'sync')).toBeUndefined();
  });

  test('another account asks before it receives the budget of this device', async ({ page }) => {
    await switchOn(page);
    await page.evaluate(() => {
      localStorage.removeItem('fake-cloud:session');
      localStorage.setItem('fake-cloud:other', '1');
    });
    await page.reload();
    await expect(row(page)).toContainText('À reconnecter');
    const sent = () =>
      page.evaluate(() => localStorage.getItem('fake-cloud:document:other') !== null);
    const chooseOther = () =>
      sheet(page).getByRole('button', { name: 'Se connecter avec Google' }).click();

    await row(page).click();
    await chooseOther();
    await expect(sheet(page)).toContainText('camille@example.com, et vous venez de choisir alex');
    expect((await new AxeBuilder({ page }).include('dialog[open]').analyze()).violations).toEqual(
      [],
    );
    await sheet(page).getByRole('button', { name: 'Annuler' }).click();
    await expect(sheet(page)).toContainText('Votre session Google a pris fin');
    expect(await sent()).toBe(false);
    expect(await stored(page, 'sync')).toMatchObject({ uid: 'demo' });

    await chooseOther();
    await sheet(page).getByRole('button', { name: 'Envoyer sur ce compte' }).click();
    await expect(sheet(page).getByRole('status')).toContainText('À jour');
    await expect(sheet(page)).toContainText('Connecté avec alex@example.com');
    expect(await sent()).toBe(true);
  });

  test('deleting the account erases the online copy and leaves the budget here', async ({
    page,
  }) => {
    await switchOn(page);
    await sheet(page).getByRole('button', { name: 'Supprimer mon compte' }).click();
    await expect(sheet(page)).toContainText('effacés pour toujours');
    expect(await online(page)).toBeDefined();
    await sheet(page).getByRole('button', { name: 'Supprimer mon compte' }).click();
    await expect(sheet(page)).toContainText('votre budget ne quitte pas cet appareil');
    expect(await online(page)).toBeUndefined();
    expect(await stored(page, 'sync')).toBeUndefined();
    expect(await stored(page, 'budget')).toBeDefined();
  });

  test('signing out sends the last change, then takes the budget off this device', async ({
    page,
  }) => {
    await switchOn(page);
    await changeHere(page, 45600);
    await sheet(page).getByRole('button', { name: 'Se déconnecter' }).click();
    await sheet(page).getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(screen(page, 'SignIn')).toBeVisible();
    expect(await online(page)).toEqual({ revision: 2, minBalance: 45600 });
    expect(await stored(page, 'budget')).toBeUndefined();
    expect(await stored(page, 'sync')).toBeUndefined();
  });

  test('signing out without network erases nothing', async ({ page }) => {
    await switchOn(page);
    await changeHere(page, 45600);
    await page.evaluate(() => localStorage.setItem('fake-cloud:failure', 'offline'));
    await sheet(page).getByRole('button', { name: 'Se déconnecter' }).click();
    await sheet(page).getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(sheet(page).getByRole('alert')).toContainText('rien n’a été retiré');
    expect(await stored(page, 'budget')).toBeDefined();
    expect(await stored(page, 'sync')).toBeDefined();
  });
});
