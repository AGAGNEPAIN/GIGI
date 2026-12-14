import { expect, test } from '@playwright/test';
import { clearKeypad, open, screen, stored, typeOnKeypad } from './helpers';

const sheet = (page: import('@playwright/test').Page) => page.locator('dialog[open]');

test.describe('settings', () => {
  test('shows the budget counts and the preferences as in the mockup', async ({ page }) => {
    await open(page, '/settings');
    await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Revenus/ })).toContainText('3 revenus');
    await expect(page.getByRole('button', { name: /Événements/ })).toContainText('2 actifs');
    await expect(page.getByRole('button', { name: /Scénarios/ })).toContainText('2 scénarios');
    await expect(page.getByRole('button', { name: /Devise et langue/ })).toContainText(
      'Euro · Français',
    );
    await expect(page.getByRole('button', { name: /Solde minimum de sécurité/ })).toContainText(
      '0 €',
    );
    await expect(page.getByRole('button', { name: /Découvert autorisé/ })).toContainText('0 €');
    await expect(page.getByRole('button', { name: /Jour de début de mois/ })).toContainText('Le 1');
    await expect(page.getByRole('switch', { name: 'Rappel mensuel' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByRole('switch', { name: 'Verrouillage' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(
      page
        .getByRole('navigation', { name: 'Navigation principale' })
        .getByRole('button', { name: 'Réglages' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test('the backup banner warns after 30 days only (34 days in the seed, 61 days, never)', async ({
    page,
  }) => {
    await open(page, '/settings');
    await expect(page.getByTestId('backup-status')).toHaveText(
      'Dernière sauvegarde : il y a 34 jours',
    );
    await expect(page.getByTestId('backup-status')).toHaveAttribute('data-stale', 'true');
    await page.evaluate(() => localStorage.clear());
    await open(page, '/settings', { seed: 'fiction-stale' });
    await expect(page.getByTestId('backup-status')).toHaveText(
      'Dernière sauvegarde : il y a 61 jours',
    );
    await page.evaluate(() => localStorage.clear());
    await open(page, '/settings', { seed: 'fiction' });
    await expect(page.getByTestId('backup-status')).toHaveText('Aucune sauvegarde pour le moment');
    await expect(page.getByTestId('backup-status')).toHaveAttribute('data-stale', 'true');
    await page.evaluate(() => localStorage.clear());
    await open(page, '/settings', { seed: 'transfer-settings', today: '2026-11-10' });
    await expect(page.getByTestId('backup-status')).toHaveText(
      'Dernière sauvegarde : il y a 16 jours',
    );
    await expect(page.getByTestId('backup-status')).toHaveAttribute('data-stale', 'false');
  });

  test('Exporter downloads a backup file and updates the date of the last backup', async ({
    page,
  }) => {
    await open(page, '/settings');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exporter' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('gigi-sauvegarde-2026-11-28.json');
    const text = await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8');
    const backup = JSON.parse(text);
    expect(backup.app).toBe('gigi');
    expect(backup.data.incomes).toHaveLength(3);
    await expect(page.getByTestId('backup-status')).toHaveText('Dernière sauvegarde : aujourd’hui');
    await expect(page.getByTestId('backup-status')).toHaveAttribute('data-stale', 'false');
    expect((await stored(page, 'settings')).lastBackupDay).toBe('2026-11-28');
  });

  test('Partager only appears when the device can share a file', async ({ page }) => {
    await open(page, '/settings');
    await expect(page.getByRole('button', { name: 'Partager' })).toHaveCount(0);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', { value: async () => {}, configurable: true });
    });
    await open(page, '/settings');
    const share = page.getByRole('button', { name: 'Partager' });
    await expect(share).toBeVisible();
    expect((await share.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const name of ['Exporter', 'Restaurer']) {
      const box = (await page.getByRole('button', { name }).boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
    // Larger text and longer words (pseudo-locale) still fit in the three columns.
    await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await page.goto('/?seed=transfer-settings&storage=local&lang=xx#/settings');
    await page.reload();
    await expect(page.locator('[data-screen]')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
  });

  test('Partager shares the backup file and updates the date of the last backup', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { shared: unknown[] };
      w.shared = [];
      Object.defineProperty(navigator, 'canShare', {
        value: (d: { files?: File[] }) => (d.files?.length ?? 0) > 0,
        configurable: true,
      });
      Object.defineProperty(navigator, 'share', {
        value: async (d: { files: File[] }) => {
          w.shared.push({
            name: d.files[0]!.name,
            type: d.files[0]!.type,
            text: await d.files[0]!.text(),
          });
        },
        configurable: true,
      });
    });
    await open(page, '/settings');
    await page.getByRole('button', { name: 'Partager' }).click();
    await expect(page.getByTestId('backup-status')).toHaveText('Dernière sauvegarde : aujourd’hui');
    const shared = await page.evaluate(
      () =>
        (window as unknown as { shared: { name: string; type: string; text: string }[] }).shared,
    );
    expect(shared).toHaveLength(1);
    expect(shared[0]!.name).toBe('gigi-sauvegarde-2026-11-28.json');
    expect(shared[0]!.type).toBe('application/json');
    const backup = JSON.parse(shared[0]!.text);
    expect(backup.app).toBe('gigi');
    expect(backup.data.incomes).toHaveLength(3);
    expect((await stored(page, 'settings')).lastBackupDay).toBe('2026-11-28');
  });

  test('a dismissed share sheet is not an error and keeps the old backup date', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', {
        value: async () => {
          throw new DOMException('dismissed', 'AbortError');
        },
        configurable: true,
      });
    });
    await open(page, '/settings', { seed: 'fiction' });
    await page.getByRole('button', { name: 'Partager' }).click();
    await expect(page.getByTestId('backup-status')).toHaveText('Aucune sauvegarde pour le moment');
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect((await stored(page, 'settings'))?.lastBackupDay).toBeUndefined();
  });

  test('when sharing fails the backup is downloaded instead', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', {
        value: async () => {
          throw new DOMException('refused', 'NotAllowedError');
        },
        configurable: true,
      });
    });
    await open(page, '/settings');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Partager' }).click();
    expect((await download).suggestedFilename()).toBe('gigi-sauvegarde-2026-11-28.json');
    await expect(page.getByTestId('backup-status')).toHaveText('Dernière sauvegarde : aujourd’hui');
  });

  test('the minimum balance is edited in a sheet with the keypad and saved', async ({ page }) => {
    await open(page, '/settings');
    await page.getByRole('button', { name: /Solde minimum de sécurité/ }).click();
    await expect(
      sheet(page).getByRole('heading', { name: 'Solde minimum de sécurité' }),
    ).toBeVisible();
    await clearKeypad(page);
    await typeOnKeypad(page, '250');
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('button', { name: /Solde minimum de sécurité/ })).toContainText(
      '250 €',
    );
    expect((await stored(page, 'budget')).data.budget.minBalance).toBe(25000);
  });

  test('the minimum balance may be negative, the overdraft may not', async ({ page }) => {
    await open(page, '/settings');
    await page.getByRole('button', { name: /Solde minimum de sécurité/ }).click();
    await clearKeypad(page);
    await sheet(page).getByRole('button', { name: 'Moins' }).click();
    await typeOnKeypad(page, '100');
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('button', { name: /Solde minimum de sécurité/ })).toContainText(
      '− 100 €',
    );
    await page.getByRole('button', { name: /Découvert autorisé/ }).click();
    await clearKeypad(page);
    await sheet(page).getByRole('button', { name: 'Moins' }).click();
    await typeOnKeypad(page, '5');
    await expect(sheet(page).getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await sheet(page).getByRole('button', { name: 'Moins' }).click();
    await clearKeypad(page);
    await typeOnKeypad(page, '300');
    await sheet(page).getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('button', { name: /Découvert autorisé/ })).toContainText('300 €');
    const b = (await stored(page, 'budget')).data.budget;
    expect([b.minBalance, b.overdraft]).toEqual([-10000, 30000]);
  });

  test('the month start day is chosen on a day grid', async ({ page }) => {
    await open(page, '/settings');
    await page.getByRole('button', { name: /Jour de début de mois/ }).click();
    await sheet(page).getByRole('button', { name: '15', exact: true }).click();
    await expect(page.getByRole('button', { name: /Jour de début de mois/ })).toContainText(
      'Le 15',
    );
    expect((await stored(page, 'budget')).data.budget.periodStartDay).toBe(15);
  });

  test('currency and language open a sheet', async ({ page }) => {
    await open(page, '/settings');
    await page.getByRole('button', { name: /Devise et langue/ }).click();
    await expect(sheet(page).getByRole('button', { name: 'Euro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(sheet(page).getByRole('button', { name: 'Français' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await sheet(page).getByRole('button', { name: 'Français' }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  });

  test('the monthly reminder asks for the day, needs no permission, and can be switched off', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'Notification', {
        value: {
          permission: 'default',
          requestPermission: async () => {
            throw new Error('must not be asked');
          },
        },
        configurable: true,
      });
    });
    await open(page, '/settings', { seed: 'fiction' });
    const toggle = page.getByRole('switch', { name: 'Rappel mensuel' });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(sheet(page).getByRole('heading', { name: 'Rappel mensuel' })).toBeVisible();
    await expect(sheet(page)).toContainText('quand vous ouvrez l’application');
    await expect(sheet(page)).not.toContainText('autorisation');
    await sheet(page).getByRole('button', { name: 'Annuler' }).click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect((await stored(page, 'settings'))?.reminderDay).toBeUndefined();

    await toggle.click();
    await sheet(page).getByRole('button', { name: '12', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'Activer le rappel' }).click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect.poll(async () => (await stored(page, 'settings'))?.reminderDay).toBe(12);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect.poll(async () => (await stored(page, 'settings'))?.reminderDay).toBeUndefined();
  });

  test('the lock switch opens the code creation, and cancelling leaves the lock off', async ({
    page,
  }) => {
    await open(page, '/settings');
    const lock = page.getByRole('switch', { name: 'Verrouillage' });
    await lock.click();
    await expect(screen(page, 'LockSetup')).toBeVisible();
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(screen(page, 'Settings')).toBeVisible();
    await expect(lock).toHaveAttribute('aria-checked', 'false');
    expect((await stored(page, 'settings'))?.lock).toBeUndefined();
  });

  test('"Refaire la configuration" goes to the start screen and keeps the data', async ({
    page,
  }) => {
    await open(page, '/settings');
    await page.getByRole('button', { name: 'Refaire la configuration' }).click();
    await expect(page).toHaveURL(/#\/start$/);
    expect(await stored(page, 'budget')).toBeDefined();
  });

  test('deleting everything asks first, can be cancelled, and then erases all data', async ({
    page,
  }) => {
    await open(page, '/settings');
    await page.getByRole('button', { name: 'Supprimer toutes mes données' }).click();
    await expect(
      sheet(page).getByRole('heading', { name: 'Supprimer toutes mes données ?' }),
    ).toBeVisible();
    await expect(sheet(page)).toContainText('Cette action est définitive.');
    await sheet(page).getByRole('button', { name: 'Annuler' }).click();
    expect(await stored(page, 'budget')).toBeDefined();
    await page.getByRole('button', { name: 'Supprimer toutes mes données' }).click();
    await sheet(page).getByRole('button', { name: 'Tout supprimer' }).click();
    await expect(page).toHaveURL(/#\/start$/);
    expect(await stored(page, 'budget')).toBeUndefined();
    expect(await stored(page, 'draft')).toBeUndefined();
    const settings = await stored(page, 'settings');
    expect(settings?.lastBackupDay).toBeUndefined();
  });

  test('"Restaurer" opens the restore screen; the three budget rows open their lists', async ({
    page,
  }) => {
    await open(page, '/settings');
    await page.getByRole('button', { name: 'Restaurer' }).click();
    await expect(screen(page, 'RestoreFile')).toBeVisible();
    await open(page, '/settings');
    await page.getByRole('button', { name: /Revenus/ }).click();
    await expect(page).toHaveURL(/#\/settings\/incomes$/);
  });

  test('without a budget the settings send the user to the start screen', async ({ page }) => {
    await open(page, '/settings', { seed: 'none' });
    await expect(page).toHaveURL(/#\/start$/);
  });
});
