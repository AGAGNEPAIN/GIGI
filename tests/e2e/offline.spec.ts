import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { expectNoAxeViolation, screenText } from './items-table-closing/helpers';

// The test build is a production build, so the service worker is registered like in a real release.
const START = '/?seed=fiction&today=2026-11-28&storage=local#/home';

/** Loads the app and waits until the service worker is active, controls the page and has filled its cache. */
async function loadAndWaitForWorker(page: Page): Promise<void> {
  await page.goto(START);
  await expect(page.locator('[data-screen="Home"]')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

const goOffline = (context: BrowserContext) => context.setOffline(true);

test.describe('offline', () => {
  test('the manifest is linked and describes a French standalone app with an icon', async ({
    page,
    request,
  }) => {
    await page.goto(START);
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const manifest = await (await request.get(new URL(href!, page.url()).href)).json();
    expect(manifest).toMatchObject({
      name: 'GIGI',
      lang: 'fr',
      display: 'standalone',
      theme_color: '#14121f',
      background_color: '#f1ecff',
    });
    const icon = manifest.icons[0];
    expect((await request.get(new URL(icon.src, page.url()).href)).ok()).toBe(true);
  });

  test('the cache holds the shell and every built asset', async ({ page }) => {
    await loadAndWaitForWorker(page);
    const cached = await page.evaluate(async () => {
      const names = (await caches.keys()).filter((k) => k.startsWith('gigi-'));
      const cache = await caches.open(names[0]!);
      return { names, urls: (await cache.keys()).map((r) => new URL(r.url).pathname) };
    });
    expect(cached.names).toHaveLength(1);
    expect(cached.urls).toContain('/index.html');
    expect(cached.urls.some((u) => /^\/assets\/index-.*\.js$/.test(u))).toBe(true);
    expect(cached.urls.some((u) => /^\/assets\/index-.*\.css$/.test(u))).toBe(true);
    expect(cached.urls.some((u) => u.endsWith('.woff2'))).toBe(true);
    expect(cached.urls).toContain('/manifest.webmanifest');
    expect(cached.urls).not.toContain('/sw.js');
  });

  test('home, a sub-screen and a hard reload of a deep link work offline, data included', async ({
    page,
    context,
  }) => {
    await loadAndWaitForWorker(page);
    const homeOnline = await screenText(page);
    await goOffline(context);

    // Reload of the home screen.
    await page.reload();
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
    expect(await screenText(page)).toBe(homeOnline);
    await expect(page.locator('[data-screen="Home"]')).toContainText(/2\s590\s€/);
    await expectNoAxeViolation(page);

    // A sub-screen, reached by the interface.
    await page.getByRole('button', { name: /Voir le détail/ }).click();
    await expect(page.locator('[data-screen="Today"]')).toBeVisible();

    // Hard reload of a deep link (a fresh navigation, not a reload).
    await page.goto('about:blank');
    await page.goto('/?seed=fiction&today=2026-11-28&storage=local#/table');
    await expect(page.locator('[data-screen="Table"]')).toBeVisible();
    await expect(page.getByRole('rowheader', { name: /Loyer ou crédit/ })).toBeVisible();
    await expectNoAxeViolation(page);
    // Same without any query string, as when the installed app is opened from the home screen.
    await page.goto('about:blank');
    await page.goto('/?storage=local&today=2026-11-28#/settings');
    await expect(page.locator('[data-screen]')).toBeVisible();
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
  });

  test('a change made offline is saved and survives an offline reload', async ({
    page,
    context,
  }) => {
    await loadAndWaitForWorker(page);
    await goOffline(context);
    await page.goto('about:blank');
    await page.goto('/?seed=fiction&today=2026-11-28&storage=local#/checkpoint');
    await expect(page.locator('[data-screen="Checkpoint"]')).toBeVisible();
    await page.getByLabel('Solde actuel').fill('1500');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await page.getByRole('button', { name: 'Oui, ce solde est correct' }).click();
    await expect(page.locator('[data-screen="CheckpointSaved"]')).toBeVisible();
    const stored = await page.evaluate(() => localStorage.getItem('gigi:data:budget'));
    expect(stored).toContain('150000');
    await page.goto('about:blank');
    await page.goto('/?seed=fiction&today=2026-11-28&storage=local#/home');
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('gigi:data:budget'))).toContain('150000');
  });

  test('no request leaves the app: every request of a visit is to its own origin', async ({
    page,
  }) => {
    const foreign: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (!['data:', 'blob:', 'about:'].includes(u.protocol) && u.hostname !== 'localhost')
        foreign.push(r.url());
    });
    await loadAndWaitForWorker(page);
    for (const path of ['/month/2027-02', '/table', '/simulate', '/settings', '/today'])
      await page.goto(`/?seed=fiction&today=2026-11-28&storage=local#${path}`);
    expect(foreign).toEqual([]);
  });
});
