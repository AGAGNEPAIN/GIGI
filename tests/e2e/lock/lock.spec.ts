/* eslint-disable @typescript-eslint/no-explicit-any */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type CDPSession, type Page } from '@playwright/test';

// The phone is French, like in the other groups.
test.use({ locale: 'fr-FR' });

const TEST_PIN = '1234';
const GATE = '[data-screen="LockGate"]';

const openLocked = (page: Page, hash = '/home', extra = '') =>
  page.goto(`/?seed=locked&today=2026-11-28&storage=local${extra}#${hash}`);
const openApp = (page: Page, hash = '/settings', extra = '') =>
  page.goto(`/?seed=fiction&today=2026-11-28&storage=local${extra}#${hash}`);

async function pin(page: Page, digits: string): Promise<void> {
  for (const d of digits) await page.getByRole('button', { name: d, exact: true }).click();
}
async function stored(page: Page, key: string): Promise<any> {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(`gigi:data:${k}`);
    return raw === null ? undefined : JSON.parse(raw);
  }, key);
}
async function allStoredText(page: Page): Promise<string> {
  return page.evaluate(() =>
    Object.keys(localStorage)
      .map((k) => `${k}=${localStorage.getItem(k)}`)
      .join('\n'),
  );
}
const lockSwitch = (page: Page) => page.getByRole('switch', { name: 'Verrouillage' });
const alertText = (page: Page) => page.getByRole('alert').first();

/** Opens the locked app and passes the lock with the test PIN, then lands on `hash`. */
async function unlocked(page: Page, hash = '/settings'): Promise<void> {
  await openLocked(page, hash);
  await expect(page.locator(GATE)).toBeVisible();
  await pin(page, TEST_PIN);
  await expect(page.locator(GATE)).toHaveCount(0);
}

/** A Chromium virtual platform authenticator with user verification (Face ID / fingerprint stand-in). */
async function virtualAuthenticator(page: Page): Promise<{ cdp: CDPSession; id: string }> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { cdp, id: authenticatorId };
}

/** Switches the lock on from the settings with the test PIN (and no biometrics). */
async function enableLock(page: Page): Promise<void> {
  await openApp(page, '/settings');
  await lockSwitch(page).click();
  await pin(page, TEST_PIN);
  await pin(page, TEST_PIN);
  await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
}

test.describe('enabling the lock from the settings', () => {
  test('a different confirmation is refused, then the code is saved as a salted hash', async ({
    page,
  }) => {
    await openApp(page);
    await expect(lockSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await lockSwitch(page).click();
    await expect(page.locator('[data-screen="LockSetup"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Créer un code' })).toBeVisible();
    await expect(page.getByText('ne chiffre pas vos données')).toBeVisible();

    await pin(page, TEST_PIN);
    await expect(page.getByRole('heading', { name: 'Confirmez le code' })).toBeVisible();
    await pin(page, '1235');
    // Mismatch: the message, and the first step again.
    await expect(alertText(page)).toContainText('Les deux codes ne sont pas identiques');
    await expect(page.getByRole('heading', { name: 'Créer un code' })).toBeVisible();
    expect((await stored(page, 'settings'))?.lock).toBeUndefined();

    await pin(page, TEST_PIN);
    await pin(page, TEST_PIN);
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await expect(lockSwitch(page)).toHaveAttribute('aria-checked', 'true');
    // Honest explanation under the switch, and the rows of an enabled lock.
    await expect(page.getByText('Il ne chiffre pas vos données')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Changer le code' })).toBeVisible();

    const settings = await stored(page, 'settings');
    expect(settings.lockEnabled).toBe(true);
    expect(settings.lock).toMatchObject({ kind: 'pin', iterations: 210000, failedAttempts: 0 });
    expect(Buffer.from(settings.lock.salt, 'base64')).toHaveLength(16);
    expect(Buffer.from(settings.lock.hash, 'base64')).toHaveLength(32);
    // The PIN itself is nowhere in the storage.
    expect(await allStoredText(page)).not.toMatch(/"1234"|"pin":/);
  });

  test('no biometrics offer when the device has none', async ({ page }) => {
    await enableLock(page);
    await expect(page.getByRole('switch', { name: 'Face ID / empreinte' })).toHaveCount(0);
  });

  test('"Annuler" on the first step leaves everything as it was', async ({ page }) => {
    await openApp(page);
    await lockSwitch(page).click();
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await expect(lockSwitch(page)).toHaveAttribute('aria-checked', 'false');
  });

  test('the keyboard works too, and the backspace key erases', async ({ page }) => {
    await openApp(page, '/settings/lock/setup');
    await page.keyboard.type('12');
    await expect(page.getByRole('img', { name: '2 sur 4 chiffres saisis' })).toBeVisible();
    await page.getByRole('button', { name: 'Effacer le dernier chiffre' }).click();
    await expect(page.getByRole('img', { name: '1 sur 4 chiffres saisis' })).toBeVisible();
    await page.keyboard.press('Backspace');
    await expect(page.getByRole('img', { name: '0 sur 4 chiffres saisis' })).toBeVisible();
  });
});

test.describe('the lock screen', () => {
  test('after a reload the app is locked, on the same address, with nothing else on the page', async ({
    page,
  }) => {
    await enableLock(page);
    await page.reload();
    await expect(page.locator(GATE)).toBeVisible();
    await expect(page).toHaveURL(/#\/settings$/);
    await expect(page.locator('[data-screen]')).toHaveCount(1);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('switch')).toHaveCount(0);
    // Only the lock screen's own buttons can be focused.
    const outside = await page.evaluate(
      () =>
        [...document.querySelectorAll('button, a[href], input, select, textarea')].filter(
          (el) => !el.closest('[data-screen="LockGate"]') && !el.closest('dialog'),
        ).length,
    );
    expect(outside).toBe(0);
  });

  test('a wrong PIN shows an error with the tries left; the right one opens the app', async ({
    page,
  }) => {
    await openLocked(page, '/settings');
    await pin(page, '0000');
    await expect(alertText(page)).toContainText('Code incorrect. Encore 4 essais avant une pause.');
    await expect(page.locator(GATE)).toBeVisible();
    await pin(page, TEST_PIN);
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await expect(page).toHaveURL(/#\/settings$/);
  });

  test('five wrong PINs start a delay that a reload does not reset, even for the right PIN', async ({
    page,
  }) => {
    await openLocked(page, '/home');
    for (let i = 0; i < 5; i++) await pin(page, '0000');
    await expect(alertText(page)).toContainText('Trop d’essais.');
    await expect(page.getByRole('timer')).toContainText(/Réessayez dans (29|30) s/);
    const settings = await stored(page, 'settings');
    expect(settings.lock.failedAttempts).toBe(5);

    // The right PIN is refused while the delay runs.
    await pin(page, TEST_PIN);
    await expect(page.locator(GATE)).toBeVisible();
    expect((await stored(page, 'settings')).lock.failedAttempts).toBe(5);

    // A reload keeps it.
    await page.reload();
    await expect(page.getByRole('timer')).toContainText(/Réessayez dans \d+ s/);
    await pin(page, TEST_PIN);
    await expect(page.locator(GATE)).toBeVisible();

    // 31 seconds later (fake clock), the right PIN opens the app and the counter is cleared.
    await page.clock.install();
    await page.clock.fastForward(31_000);
    await expect(page.getByRole('timer')).toHaveCount(0);
    await pin(page, TEST_PIN);
    await expect(page.locator(GATE)).toHaveCount(0);
    expect((await stored(page, 'settings')).lock.failedAttempts).toBe(0);
  });

  test('after the delay a new wrong PIN raises it to one minute', async ({ page }) => {
    await openLocked(page, '/home');
    for (let i = 0; i < 5; i++) await pin(page, '0000');
    await expect(page.getByRole('timer')).toBeVisible();
    await page.clock.install();
    await page.clock.fastForward(31_000);
    await expect(page.getByRole('timer')).toHaveCount(0);
    await pin(page, '1111');
    await expect(page.getByRole('timer')).toContainText(/Réessayez dans (59|60) s|1 min/);
    expect((await stored(page, 'settings')).lock.failedAttempts).toBe(6);
  });

  test('the back button and the address cannot bypass it', async ({ page }) => {
    await openLocked(page, '/home');
    await expect(page.locator(GATE)).toBeVisible();
    await page.evaluate(() => (location.hash = '#/table'));
    await expect(page.locator(GATE)).toBeVisible();
    await expect(page.locator('[data-screen="Table"]')).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.locator(GATE)).toBeVisible();
    await expect(page.locator('[data-screen="Home"]')).toHaveCount(0);
    await page.goForward();
    await expect(page.locator(GATE)).toBeVisible();
    await expect(page.locator('[data-screen="Table"]')).toHaveCount(0);
    await page.evaluate(() => (location.hash = '#/settings/lock/disable'));
    await expect(page.locator(GATE)).toBeVisible();
    // After the PIN the app opens on the address that was asked.
    await pin(page, TEST_PIN);
    await expect(page.locator(GATE)).toHaveCount(0);
  });

  test('the app locks again after more than 30 s hidden, not after less', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-28T10:00:00') });
    await unlocked(page, '/home');
    const visibility = (state: 'hidden' | 'visible') =>
      page.evaluate((s) => {
        Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, state);

    await visibility('hidden');
    await page.clock.fastForward(20_000);
    await visibility('visible');
    await expect(page.locator(GATE)).toHaveCount(0);

    await visibility('hidden');
    await page.clock.fastForward(31_000);
    await visibility('visible');
    await expect(page.locator(GATE)).toBeVisible();
    await expect(page).toHaveURL(/#\/home$/);
    await pin(page, TEST_PIN);
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
  });
});

test.describe('"Code oublié ?"', () => {
  test('explains, then erases the data and goes to the start screen', async ({ page }) => {
    await openLocked(page, '/home');
    await page.getByRole('button', { name: 'Code oublié ?' }).click();
    const sheet = page.getByRole('dialog', { name: 'Code oublié' });
    await expect(sheet).toContainText('effacer les données de cet appareil');
    await expect(sheet).toContainText('restaurer une sauvegarde');
    // Cancelling keeps everything.
    await sheet.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.locator(GATE)).toBeVisible();
    expect(await stored(page, 'budget')).toBeDefined();

    await page.getByRole('button', { name: 'Code oublié ?' }).click();
    await sheet.getByRole('button', { name: 'Effacer les données de cet appareil' }).click();
    await expect(page).toHaveURL(/#\/start$/);
    await expect(page.locator('[data-screen="Welcome"]')).toBeVisible();
    await expect(page.locator(GATE)).toHaveCount(0);
    expect(await stored(page, 'budget')).toBeUndefined();
    expect((await stored(page, 'settings'))?.lock).toBeUndefined();
    // A reload does not lock a device that has no data (no seed this time: it would load the data again).
    await page.goto('/?storage=local#/start');
    await expect(page.locator('[data-screen="Welcome"]')).toBeVisible();
  });
});

test.describe('disabling and changing the code', () => {
  test('switching off asks for the PIN; a wrong one is refused', async ({ page }) => {
    await unlocked(page, '/settings');
    await expect(lockSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await lockSwitch(page).click();
    await expect(page.locator('[data-screen="LockDisable"]')).toBeVisible();
    await pin(page, '9999');
    await expect(alertText(page)).toContainText('Code incorrect');
    await expect(page.locator('[data-screen="LockDisable"]')).toBeVisible();
    await pin(page, TEST_PIN);
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await expect(lockSwitch(page)).toHaveAttribute('aria-checked', 'false');
    const settings = await stored(page, 'settings');
    expect(settings.lock).toBeUndefined();
    expect(settings.lockEnabled).toBe(false);
    await page.reload();
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
  });

  test('"Annuler" on the disable screen keeps the lock on', async ({ page }) => {
    await unlocked(page, '/settings');
    await lockSwitch(page).click();
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(lockSwitch(page)).toHaveAttribute('aria-checked', 'true');
    expect((await stored(page, 'settings')).lock).toBeDefined();
  });

  test('"Changer le code" asks for the old one, then a new one twice; the old one stops working', async ({
    page,
  }) => {
    await unlocked(page, '/settings');
    await page.getByRole('button', { name: 'Changer le code' }).click();
    await expect(page.getByRole('heading', { name: 'Code actuel' })).toBeVisible();
    await pin(page, '0000');
    await expect(alertText(page)).toContainText('Code incorrect');
    await pin(page, TEST_PIN);
    await expect(page.getByRole('heading', { name: 'Nouveau code' })).toBeVisible();
    await pin(page, '5678');
    await pin(page, '5678');
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();

    await page.reload();
    await expect(page.locator(GATE)).toBeVisible();
    await pin(page, TEST_PIN);
    await expect(alertText(page)).toContainText('Code incorrect');
    await pin(page, '5678');
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
  });

  test('the change and disable routes of a device with no lock go back to the settings', async ({
    page,
  }) => {
    await openApp(page, '/settings/lock/disable');
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/settings/lock/change'));
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
  });

  test('the setup route with a lock already set, and an unknown route, go back to the settings', async ({
    page,
  }) => {
    await unlocked(page, '/settings');
    await page.evaluate(() => (location.hash = '#/settings/lock/setup'));
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/settings/lock/nonsense'));
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
  });
});

test.describe('onboarding: the code step', () => {
  const openOnboarding = (page: Page) =>
    page.goto('/?seed=onboarding-full&today=2026-11-28&storage=local#/onboarding/lock');

  test('keeps only the hash in the draft, and applies nothing before the end', async ({ page }) => {
    await openOnboarding(page);
    await page.getByRole('radio', { name: /Code à 4 chiffres/ }).click();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('[data-screen="LockPinSetup"]')).toBeVisible();
    await pin(page, '4321');
    await pin(page, '4321');
    // A code only (no biometric step): the annex comes back to the review.
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    const draft = await stored(page, 'draft');
    expect(draft.state.lock).toBe('pin');
    expect(draft.state.lockSetup.pin).toMatchObject({ iterations: 210000 });
    expect(JSON.stringify(draft)).not.toContain('4321');
    expect((await stored(page, 'settings'))?.lock).toBeUndefined();

    await page.evaluate(() => (location.hash = '#/onboarding/review'));
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const settings = await stored(page, 'settings');
    expect(settings.lock).toMatchObject({ kind: 'pin' });
    expect(settings.lockEnabled).toBe(true);
    // The session that just created the code is open; the next start asks for it.
    await expect(page.locator(GATE)).toHaveCount(0);
    await page.reload();
    await expect(page.locator(GATE)).toBeVisible();
    await pin(page, '4321');
    await expect(page.locator('[data-screen="Home"]')).toBeVisible();
  });

  test('a mismatch asks again; "Retour" goes back to the lock step; changing the choice drops the code', async ({
    page,
  }) => {
    await openOnboarding(page);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pin(page, '1111');
    await pin(page, '2222');
    await expect(alertText(page)).toContainText('pas identiques');
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page.locator('[data-screen="OnboardingLock"]')).toBeVisible();

    // A code, then another choice: the collected code is dropped.
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pin(page, '1111');
    await pin(page, '1111');
    // (no biometrics in this browser: the step says so)
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    expect((await stored(page, 'draft')).state.lockSetup).toBeDefined();
    await page.goto('/?storage=local#/onboarding/lock');
    await page.getByRole('radio', { name: /Code à 4 chiffres/ }).click();
    expect((await stored(page, 'draft')).state.lockSetup).toBeUndefined();
  });

  test('the "no lock" choice asks for no code and comes back to the review', async ({ page }) => {
    await openOnboarding(page);
    await page.getByRole('radio', { name: /Pas de verrouillage/ }).click();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
  });
});

test.describe('biometrics (Chromium virtual authenticator)', () => {
  test('is offered after the code, created, and used to unlock; the PIN still works', async ({
    page,
  }) => {
    const { cdp, id } = await virtualAuthenticator(page);
    await openApp(page, '/settings');
    await lockSwitch(page).click();
    await pin(page, TEST_PIN);
    await pin(page, TEST_PIN);
    await expect(
      page.getByRole('heading', { name: 'Utiliser aussi Face ID / l’empreinte' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Activer' }).click();
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    const settings = await stored(page, 'settings');
    expect(settings.lock.kind).toBe('biometric');
    expect(settings.lock.credentialId).toMatch(/^[A-Za-z0-9_-]+$/);
    await expect(page.getByRole('switch', { name: 'Face ID / empreinte' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const credentials = await cdp.send('WebAuthn.getCredentials', { authenticatorId: id });
    expect(credentials.credentials).toHaveLength(1);

    // Next start: the button, one tap, the app opens.
    await page.reload();
    await expect(page.locator(GATE)).toBeVisible();
    await page.getByRole('button', { name: 'Utiliser Face ID / l’empreinte' }).click();
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();

    // A refused verification falls back to the PIN, with a message and no error page.
    await page.reload();
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId: id, isUserVerified: false });
    await page.getByRole('button', { name: 'Utiliser Face ID / l’empreinte' }).click();
    await expect(alertText(page)).toContainText('La biométrie n’a pas abouti');
    await expect(page.locator(GATE)).toBeVisible();
    await pin(page, TEST_PIN);
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
  });

  test('"Pas maintenant" keeps a code-only lock; the switch in the settings can add it later and remove it', async ({
    page,
  }) => {
    await virtualAuthenticator(page);
    await openApp(page, '/settings');
    await lockSwitch(page).click();
    await pin(page, TEST_PIN);
    await pin(page, TEST_PIN);
    await page.getByRole('button', { name: 'Pas maintenant' }).click();
    expect((await stored(page, 'settings')).lock.kind).toBe('pin');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Utiliser Face ID / l’empreinte' })).toHaveCount(
      0,
    );
    await pin(page, TEST_PIN);

    const bio = page.getByRole('switch', { name: 'Face ID / empreinte' });
    await expect(bio).toHaveAttribute('aria-checked', 'false');
    await bio.click();
    await expect(bio).toHaveAttribute('aria-checked', 'true');
    expect((await stored(page, 'settings')).lock.kind).toBe('biometric');
    await bio.click();
    await expect(bio).toHaveAttribute('aria-checked', 'false');
    const lock = (await stored(page, 'settings')).lock;
    expect(lock.kind).toBe('pin');
    expect(lock.credentialId).toBeUndefined();
  });

  test('a cancelled biometric prompt falls back to the code without an error', async ({ page }) => {
    const { cdp, id } = await virtualAuthenticator(page);
    // The user refuses verification while the credential is being created.
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId: id, isUserVerified: false });
    await openApp(page, '/settings');
    await lockSwitch(page).click();
    await pin(page, TEST_PIN);
    await pin(page, TEST_PIN);
    await page.getByRole('button', { name: 'Activer' }).click();
    await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
    await expect(lockSwitch(page)).toHaveAttribute('aria-checked', 'true');
    expect((await stored(page, 'settings')).lock.kind).toBe('pin');
  });

  test('onboarding with biometrics chosen keeps the credential id in the draft, and nothing is applied yet', async ({
    page,
  }) => {
    await virtualAuthenticator(page);
    await page.goto('/?seed=onboarding-full&today=2026-11-28&storage=local#/onboarding/lock');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pin(page, TEST_PIN);
    await pin(page, TEST_PIN);
    await page.getByRole('button', { name: 'Activer' }).click();
    await expect(page.locator('[data-screen="OnboardingReview"]')).toBeVisible();
    const draft = await stored(page, 'draft');
    expect(draft.state.lock).toBe('biometric');
    expect(draft.state.lockSetup.credentialId).toBeTruthy();
    expect(JSON.stringify(draft)).not.toContain('"1234"');
    expect((await stored(page, 'settings'))?.lock).toBeUndefined();
    await page.evaluate(() => (location.hash = '#/onboarding/review'));
    await page.getByRole('button', { name: 'Voir mon budget' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect((await stored(page, 'settings')).lock.kind).toBe('biometric');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Accessibility and layout of every new screen (they are not in the flow map, so a11y-all.spec.ts does not see them).

async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sel =
      'button, [role=radio], [role=switch], [role=tab], a[href], select, textarea, input:not([type=checkbox]):not([type=hidden]), label:has(> input[type=checkbox])';
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('dialog:not([open])')) continue;
      const box = (el.closest('[data-target]') ?? el).getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      if (box.width < 43.5 || box.height < 43.5)
        out.push(
          `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(box.height)}`,
        );
    }
    return out;
  });
}

interface ScreenCase {
  name: string;
  screen: string;
  /** Brings the page to the screen. `extra` is a query string for the pseudo-locale. */
  go: (page: Page, extra: string) => Promise<void>;
}

const cases: ScreenCase[] = [
  {
    name: 'lock screen',
    screen: 'LockGate',
    go: async (p, x) => {
      await openLocked(p, '/home', x);
    },
  },
  {
    name: 'lock screen after wrong PINs',
    screen: 'LockGate',
    go: async (p, x) => {
      await openLocked(p, '/home', x);
      await pin(p, '0000');
    },
  },
  {
    name: 'lock screen during a delay',
    screen: 'LockGate',
    go: async (p, x) => {
      await openLocked(p, '/home', x);
      for (let i = 0; i < 5; i++) await pin(p, '0000');
      await expect(p.getByRole('timer')).toBeVisible();
    },
  },
  {
    name: 'lock screen with biometrics',
    screen: 'LockGate',
    go: async (p, x) => {
      await virtualAuthenticator(p);
      await openApp(p, '/settings', x);
      await lockSwitch(p).click();
      await pin(p, TEST_PIN);
      await pin(p, TEST_PIN);
      await p.getByRole('button', { name: 'Activer' }).click();
      await expect(p.locator('[data-screen="Settings"]')).toBeVisible();
      await p.reload();
      await expect(p.getByRole('button', { name: /Utiliser Face ID/ })).toBeVisible();
    },
  },
  {
    name: 'forgotten code sheet',
    screen: 'LockGate',
    go: async (p, x) => {
      await openLocked(p, '/home', x);
      await p.getByRole('button', { name: 'Code oublié ?' }).click();
      await expect(p.getByRole('dialog')).toBeVisible();
    },
  },
  {
    name: 'create a code',
    screen: 'LockSetup',
    go: async (p, x) => {
      await openApp(p, '/settings/lock/setup', x);
    },
  },
  {
    name: 'confirm the code, with the mismatch message',
    screen: 'LockSetup',
    go: async (p, x) => {
      await openApp(p, '/settings/lock/setup', x);
      await pin(p, '1234');
      await pin(p, '4321');
      await expect(alertText(p)).toContainText('pas identiques');
    },
  },
  {
    name: 'biometrics offer',
    screen: 'LockSetup',
    go: async (p, x) => {
      await virtualAuthenticator(p);
      await openApp(p, '/settings/lock/setup', x);
      await pin(p, '1234');
      await pin(p, '1234');
      await expect(p.getByRole('button', { name: 'Activer' })).toBeVisible();
    },
  },
  {
    name: 'onboarding code, biometrics unavailable',
    screen: 'LockPinSetup',
    go: async (p, x) => {
      await p.goto(`/?seed=onboarding-full&today=2026-11-28&storage=local${x}#/onboarding/lock`);
      await p.getByRole('button', { name: /Continuer/ }).click();
      await pin(p, '1234');
      await pin(p, '1234');
      await expect(p.getByRole('button', { name: /Continuer/ })).toBeVisible();
    },
  },
  {
    name: 'onboarding code',
    screen: 'LockPinSetup',
    go: async (p, x) => {
      await p.goto(
        `/?seed=onboarding-full&today=2026-11-28&storage=local${x}#/onboarding/lock/pin`,
      );
    },
  },
  {
    name: 'change the code: current code',
    screen: 'LockChange',
    go: async (p) => {
      await unlocked(p, '/settings');
      await p.getByRole('button', { name: 'Changer le code' }).click();
    },
  },
  {
    name: 'change the code: new code',
    screen: 'LockChange',
    go: async (p) => {
      await unlocked(p, '/settings');
      await p.getByRole('button', { name: 'Changer le code' }).click();
      await pin(p, TEST_PIN);
      await expect(p.getByRole('heading', { name: 'Nouveau code' })).toBeVisible();
    },
  },
  {
    name: 'disable the lock',
    screen: 'LockDisable',
    go: async (p) => {
      await unlocked(p, '/settings');
      await lockSwitch(p).click();
    },
  },
  {
    name: 'settings with the lock on',
    screen: 'Settings',
    go: async (p) => {
      await virtualAuthenticator(p);
      await unlocked(p, '/settings');
      await expect(p.getByRole('switch', { name: 'Face ID / empreinte' })).toBeVisible();
    },
  },
];

test.describe('new screens: accessibility and layout', () => {
  for (const c of cases) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${c.name} (${scheme}): axe, 44 px targets, one h1, one main`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await c.go(page, '');
        await expect(page.locator(`[data-screen="${c.screen}"]`)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const axe = await new AxeBuilder({ page }).analyze();
        expect(
          axe.violations.map(
            (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
          ),
        ).toEqual([]);
        expect(await smallTargets(page), 'targets under 44x44').toEqual([]);
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('main, [role=main]')).toHaveCount(1);
      });
    }

    test(`${c.name}: no horizontal overflow with the pseudo-locale and a 125 % font`, async ({
      page,
    }) => {
      await c.go(page, '&lang=xx');
      await expect(page.locator(`[data-screen="${c.screen}"]`)).toBeVisible();
      await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      // The keypad stays reachable: its last row is inside the viewport.
      if (c.screen !== 'Settings') {
        const zero = page.getByRole('button', { name: '0', exact: true });
        if (await zero.count()) {
          await zero.scrollIntoViewIfNeeded();
          const box = (await zero.boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(844);
        }
      }
    });
  }
});
