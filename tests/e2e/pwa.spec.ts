import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolation } from './items-table-closing/helpers';
import { clearKeypad, typeOnKeypad } from './transfer-settings/helpers';

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

/** Serves dist/ on a free port. `publishSecondBuild(name)` makes sw.js carry another cache name from then on. */
async function serveDist() {
  let cacheName: string | undefined;
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]!);
    const file = join('dist', path === '/' ? 'index.html' : path);
    if (!file.startsWith('dist') || !existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    let body = readFileSync(file);
    if (path === '/sw.js' && cacheName)
      body = Buffer.from(
        body.toString().replace(/const CACHE = "gigi-[0-9a-f]+"/, `const CACHE = "${cacheName}"`),
      );
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://localhost:${port}`,
    publishSecondBuild: (name: string) => void (cacheName = name),
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Edits an amount of the settings in its keypad sheet and saves it (which saves the budget). */
async function saveAmount(page: Page, row: RegExp, amount: string): Promise<void> {
  const sheet = page.locator('dialog[open]');
  await page.getByRole('button', { name: row }).click();
  await clearKeypad(page);
  await typeOnKeypad(page, amount);
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(sheet).toHaveCount(0);
}

const SETTINGS = '/?seed=fiction&today=2026-11-28&storage=local#/settings';

async function loadAndWaitForWorker(
  page: Page,
  url = '/?seed=fiction&today=2026-11-28&storage=local#/home',
) {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test.describe('installability (Chromium)', () => {
  test('Chromium reports no installability error and the manifest parses without warning', async ({
    page,
  }) => {
    await loadAndWaitForWorker(page);
    const client = await page.context().newCDPSession(page);
    await client.send('Page.enable');
    // The check runs asynchronously after load: wait for it to settle on an empty list.
    await expect
      .poll(async () => (await client.send('Page.getInstallabilityErrors')).installabilityErrors, {
        timeout: 10_000,
      })
      .toEqual([]);

    const { url, data, errors } = await client.send('Page.getAppManifest');
    expect(url).toMatch(/\/manifest\.webmanifest$/);
    expect(errors).toEqual([]);
    const manifest = JSON.parse(data!);
    expect(manifest.id).toBe('gigi');
    expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toEqual([
      'any',
      'any',
      'maskable',
      'any',
    ]);
    expect(manifest.shortcuts).toHaveLength(2);
  });
});

/** The browser says that the app can be installed; its dialog answers `outcome`. */
async function offerInstall(page: Page, outcome: 'accepted' | 'dismissed') {
  await page.evaluate((answer) => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, {
      prompt: () => {
        document.documentElement.dataset.prompted = 'yes';
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: answer }),
    });
    window.dispatchEvent(event);
  }, outcome);
}

test.describe('invitation to install', () => {
  const HOME = '/?seed=fiction&today=2026-11-28&storage=local#/home';

  for (const [screen, url] of [
    ['the welcome screen', '/#/start'],
    ['the home screen', HOME],
    ['the table', HOME.replace('home', 'table')],
  ] as const)
    test(`${screen} invites as soon as the browser can install the app`, async ({ page }) => {
      await page.goto(url);
      await expect(page.locator('[data-screen]')).toBeVisible();
      const invite = page.getByTestId('install-invite');
      await expect(invite).toHaveCount(0);
      await offerInstall(page, 'accepted');
      await expect(invite).toBeVisible();
      await expectNoAxeViolation(page);
      await invite.getByRole('button', { name: 'Installer' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-prompted', 'yes');
      await expect(invite).toHaveCount(0);
    });

  for (const [name, userAgent, hint, text] of [
    [
      'an Android phone',
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
      'generic',
      'Ouvrez le menu',
    ],
    [
      'an iPhone',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      'ios',
      'Touchez Partager',
    ],
  ] as const)
    test(`${name} whose browser makes no offer is told how to install`, async ({ browser }) => {
      const context = await browser.newContext({
        userAgent,
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      await page.goto('/#/start');
      const invite = page.getByTestId('install-invite');
      await expect(invite).toHaveAttribute('data-hint', hint);
      await expect(invite).toContainText(text);
      await expect(invite.getByRole('button', { name: 'Installer' })).toHaveCount(0);
      await expectNoAxeViolation(page);
      // An offer that comes later turns the instructions into the button.
      await offerInstall(page, 'accepted');
      await expect(invite.getByRole('button', { name: 'Installer' })).toBeVisible();
      await invite.getByRole('button', { name: 'Plus tard' }).click();
      await expect(invite).toHaveCount(0);
      await context.close();
    });

  test('a refusal is remembered after a reload, and the settings keep the button', async ({
    page,
  }) => {
    await page.goto(HOME);
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
    await offerInstall(page, 'accepted');
    const invite = page.getByTestId('install-invite');
    await invite.getByRole('button', { name: 'Plus tard' }).click();
    await expect(invite).toHaveCount(0);
    await page.reload();
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
    await offerInstall(page, 'accepted');
    await expect(invite).toHaveCount(0);
    await page.evaluate(() => (location.hash = '/settings'));
    await expect(page.getByTestId('install-help')).toHaveAttribute('data-hint', 'prompt');
  });

  test('refusing in the dialog of the browser counts as a refusal', async ({ page }) => {
    await page.goto(HOME);
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
    await offerInstall(page, 'dismissed');
    const invite = page.getByTestId('install-invite');
    await invite.getByRole('button', { name: 'Installer' }).click();
    await offerInstall(page, 'dismissed');
    await expect(invite).toHaveCount(0);
  });
});

test.describe('install help in the settings', () => {
  test('a desktop browser without an install offer shows nothing', async ({ page }) => {
    await page.goto(SETTINGS);
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await expect(page.getByTestId('install-help')).toHaveCount(0);
    await expect(page.getByTestId('storage-warning')).toHaveCount(0);
  });

  test('uses the captured install offer: the button asks the browser to install', async ({
    page,
  }) => {
    await page.goto(SETTINGS);
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      Object.assign(event, {
        prompt: () => {
          (window as unknown as { __prompted: number }).__prompted =
            ((window as unknown as { __prompted?: number }).__prompted ?? 0) + 1;
          return Promise.resolve();
        },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      });
      (window as unknown as { __prevented: boolean }).__prevented = !window.dispatchEvent(event);
    });
    expect(
      await page.evaluate(() => (window as unknown as { __prevented: boolean }).__prevented),
    ).toBe(true);
    const card = page.getByTestId('install-help');
    await expect(card).toHaveAttribute('data-hint', 'prompt');
    await expect(card).toContainText('Installer l’appli');
    await expectNoAxeViolation(page);
    await card.getByRole('button', { name: 'Installer' }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __prompted?: number }).__prompted))
      .toBe(1);
    // The offer is single use: the row disappears afterwards.
    await expect(card).toHaveCount(0);
  });

  test('on an iPhone it explains the share sheet, and it is hidden once the app is installed', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto(SETTINGS);
    const card = page.getByTestId('install-help');
    await expect(card).toHaveAttribute('data-hint', 'ios');
    await expect(card).toContainText('Touchez Partager puis Sur l’écran d’accueil');
    await expect(card.getByRole('img', { name: 'Partager' })).toBeVisible();
    await expectNoAxeViolation(page);
    await context.close();

    // Launched from the home screen: navigator.standalone is true on iOS.
    const installed = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      viewport: { width: 390, height: 844 },
    });
    await installed.addInitScript(() =>
      Object.defineProperty(navigator, 'standalone', { value: true }),
    );
    const standalone = await installed.newPage();
    await standalone.goto(SETTINGS);
    await expect(standalone.locator('[data-screen="Settings"]')).toBeVisible();
    await expect(standalone.getByTestId('install-help')).toHaveCount(0);
    await installed.close();
  });

  test('an Android browser without an offer gets the generic hint', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto(SETTINGS);
    await expect(page.getByTestId('install-help')).toHaveAttribute('data-hint', 'generic');
    await context.close();
  });
});

test.describe('storage safety', () => {
  test('asks the browser to persist once after a budget is saved, and warns in the backups section if refused', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __persistCalls: number };
      w.__persistCalls = 0;
      Object.defineProperty(navigator, 'storage', {
        value: {
          persist: async () => {
            w.__persistCalls++;
            return false;
          },
          persisted: async () => false,
        },
      });
    });
    await page.goto(SETTINGS);
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    // Loading an existing budget does not ask.
    expect(
      await page.evaluate(() => (window as unknown as { __persistCalls: number }).__persistCalls),
    ).toBe(0);
    await expect(page.getByTestId('storage-warning')).toHaveCount(0);

    // Saving a change to the budget does.
    await saveAmount(page, /Solde minimum de sécurité/, '250');
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { __persistCalls: number }).__persistCalls),
      )
      .toBe(1);
    await expect(page.getByTestId('storage-warning')).toContainText('effacer les données');
    expect(await page.evaluate(() => localStorage.getItem('gigi:storage-persistence'))).toBe(
      'denied',
    );
    await expectNoAxeViolation(page);

    // The outcome is stored: a later save does not ask again.
    await saveAmount(page, /Découvert autorisé/, '300');
    await page.waitForTimeout(300);
    expect(
      await page.evaluate(() => (window as unknown as { __persistCalls: number }).__persistCalls),
    ).toBe(1);
  });
});

test.describe('update flow', () => {
  // A private static server of dist/ whose sw.js can be swapped for a "second build" (same files, another cache name).
  // It is a different origin from the preview server, so no other test can see or be disturbed by the swap.
  let site: Awaited<ReturnType<typeof serveDist>>;
  test.beforeAll(async () => {
    site = await serveDist();
  });
  test.afterAll(async () => {
    await site.close();
  });

  test('a new version waits, the banner offers Recharger, and the page reloads on the new version with the previous cache kept', async ({
    page,
  }) => {
    await loadAndWaitForWorker(
      page,
      `${site.url}/?seed=fiction&today=2026-11-28&storage=local#/home`,
    );
    const firstWorker = await page.evaluate(() => navigator.serviceWorker.controller!.scriptURL);
    const firstCaches = await page.evaluate(async () =>
      (await caches.keys()).filter((k) => k.startsWith('gigi-')),
    );
    expect(firstCaches).toHaveLength(1);
    // First install activated at once: nothing is waiting and no banner is shown.
    await expect(page.getByTestId('update-banner')).toHaveCount(0);

    // Simulate a second build: the same files under another cache name.
    site.publishSecondBuild('gigi-build2');
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())!.update();
    });

    const banner = page.getByTestId('update-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toHaveAttribute('role', 'status');
    await expect(banner).toContainText('Une nouvelle version est disponible');
    await expectNoAxeViolation(page);
    // It waits: the page is still controlled by the first worker, and both caches exist (no silent takeover).
    expect(await page.evaluate(() => navigator.serviceWorker.controller!.scriptURL)).toBe(
      firstWorker,
    );
    expect(
      await page.evaluate(() =>
        navigator.serviceWorker.getRegistration().then((r) => !!r!.waiting),
      ),
    ).toBe(true);

    const reloaded = page.waitForEvent('load');
    await banner.getByRole('button', { name: 'Recharger' }).click();
    await reloaded;
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await expect(page.getByTestId('update-banner')).toHaveCount(0);
    const state = await page.evaluate(async () => {
      const marker = await caches.open('gigi:active');
      return {
        names: (await caches.keys()).filter((k) => k.startsWith('gigi-')).sort(),
        active: await (await marker.match('active'))!.text(),
        waiting: !!(await navigator.serviceWorker.getRegistration())!.waiting,
      };
    });
    expect(state.active).toBe('gigi-build2');
    expect(state.names).toEqual([...firstCaches, 'gigi-build2'].sort());
    expect(state.waiting).toBe(false);
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
  });
});
