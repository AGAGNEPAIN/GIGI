import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'fr-FR' });

/** The cues the app played (test builds record them in `window.__cues`; no sound comes out of an automated browser). */
const cues = (page: Page) =>
  page.evaluate(() => (window as unknown as { __cues?: string[] }).__cues ?? []);
const open = async (page: Page, query: string, hash: string) => {
  await page.goto('about:blank');
  await page.goto(`/?${query}#${hash}`);
  await expect(page.locator('[data-screen]').first()).toBeVisible();
};
const FICTION = 'seed=fiction&today=2026-11-28';

test.describe('sound and haptic feedback', () => {
  test('tab bar taps climb the scale, one note per tab', async ({ page }) => {
    await open(page, FICTION, '/home');
    const nav = page.getByRole('navigation');
    await nav.getByRole('button').nth(1).click();
    await nav.getByRole('button').nth(3).click();
    expect(await cues(page)).toEqual(expect.arrayContaining(['tab:1', 'tab:3']));
  });

  test('keypad digits each have their own note, and the tap sound stays out', async ({ page }) => {
    await open(page, FICTION, '/checkpoint');
    await page.getByRole('button', { name: '7', exact: true }).click();
    await page.getByRole('button', { name: 'Effacer' }).click();
    const played = await cues(page);
    expect(played).toContain('key:7');
    expect(played).toContain('back');
    expect(played).not.toContain('tap');
  });

  test('a switch sounds its result: on, then off', async ({ page }) => {
    await open(page, FICTION, '/settings');
    const sw = page.getByRole('switch', { name: 'Sons et vibrations' });
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await sw.click();
    // Turning the sound off is silent (the preference applies at once).
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    const before = (await cues(page)).length;
    await page.getByRole('navigation').getByRole('button').first().click();
    expect((await cues(page)).length).toBe(before);
  });

  test('the sound preference survives a reload and can be switched back on', async ({ page }) => {
    await open(page, FICTION, '/settings');
    await page.getByRole('switch', { name: 'Sons et vibrations' }).click();
    await page.reload();
    const sw = page.getByRole('switch', { name: 'Sons et vibrations' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => cues(page)).toContain('switchOn');
  });

  test('saving a balance drops a coin; the check pops with confetti', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, FICTION, '/checkpoint/confirm?amount=1184000&date=2026-11-28');
    await page.getByRole('button', { name: 'Oui, ce solde est correct' }).click();
    await expect(page.locator('[data-screen="CheckpointSaved"]')).toBeVisible();
    await expect.poll(() => cues(page)).toContain('coin');
    await expect(page.locator('[data-juice-layer] span').first()).toBeAttached();
    // The pieces clean up after themselves.
    await expect(page.locator('[data-juice-layer] span')).toHaveCount(0, { timeout: 4000 });
  });

  test('with reduced motion there is no confetti, but the sound still plays', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, FICTION, '/checkpoint/confirm?amount=1184000&date=2026-11-28');
    await page.getByRole('button', { name: 'Oui, ce solde est correct' }).click();
    await expect(page.locator('[data-screen="CheckpointSaved"]')).toBeVisible();
    await expect.poll(() => cues(page)).toContain('coin');
    await expect(page.locator('[data-juice-layer] span')).toHaveCount(0);
  });

  test('closing a month is the big moment: fanfare and confetti', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, 'seed=fiction&storage=local', '/closing/2026-10');
    await page.getByRole('button', { name: 'Clôturer octobre' }).click();
    await expect(page.locator('[data-screen="ClosingDone"]')).toBeVisible();
    await expect.poll(() => cues(page)).toContain('fanfare');
    await expect(page.locator('[data-juice-layer] span').nth(30)).toBeAttached();
  });

  test('each verdict has its own sound', async ({ page }) => {
    for (const [amount, cue] of [
      [30000, 'verdictYes'],
      [60000, 'verdictTight'],
      [70000, 'verdictNo'],
    ] as const) {
      await open(page, FICTION, `/simulate?amount=${amount}&date=2026-11-20`);
      await expect.poll(() => cues(page)).toContain(cue);
    }
  });

  test('a wrong PIN shakes the dots and sounds an error; the right one unlocks', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, 'seed=locked&today=2026-11-28&storage=local', '/home');
    for (const d of '0000') await page.getByRole('button', { name: d, exact: true }).click();
    await expect.poll(() => cues(page)).toContain('error');
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.querySelector('.dots')!.getAnimations().length > 0 ? 'shaking' : 'still',
        ),
      )
      .toBe('shaking');
    for (const d of '1234') await page.getByRole('button', { name: d, exact: true }).click();
    await expect.poll(() => cues(page)).toContain('unlock');
  });

  test('a delete confirmation sounds like a delete, not like a tap', async ({ page }) => {
    await open(page, FICTION, '/settings');
    await page.getByRole('button', { name: 'Supprimer toutes mes données' }).click();
    expect(await cues(page)).toContain('sheetOpen');
    await page.getByRole('dialog').getByRole('button', { name: 'Tout supprimer' }).click();
    await expect.poll(() => cues(page)).toContain('delete');
  });

  test('a field that turns invalid shakes and sounds an error', async ({ page }) => {
    await open(page, FICTION, '/home');
    await page.evaluate(() => {
      const input = document.createElement('input');
      input.id = 'probe';
      document.body.append(input);
      input.setAttribute('aria-invalid', 'true');
    });
    await expect.poll(() => cues(page)).toContain('error');
  });
});

test.describe('motion', () => {
  test('blocks of a screen settle one after the other, and end in place', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, FICTION, '/home');
    const delays = await page.evaluate(() =>
      [...document.querySelectorAll('[data-screen] > main > .content > *')]
        .slice(0, 4)
        .map((el) => getComputedStyle(el).animationDelay),
    );
    expect(delays[0]).toBe('0s');
    expect(delays[1]).toBe('0.045s');
    expect(delays[2]).toBe('0.09s');
    await page.waitForTimeout(900);
    const end = await page.evaluate(() => {
      const el = document.querySelector('[data-screen] > main > .content > *')!;
      return { opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform };
    });
    expect(end).toEqual({ opacity: '1', transform: 'none' });
  });

  test('with reduced motion nothing settles, rolls or pops', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, FICTION, '/home');
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('[data-screen] > main > .content > *')].map(
        (el) => getComputedStyle(el).animationName,
      ),
    );
    expect(new Set(names)).toEqual(new Set(['none']));
    await expect(page.locator('[data-screen="Home"]')).toContainText('2 925 €');
  });

  test('a changed amount rolls to its new value and ends exact', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, FICTION, '/simulate?amount=30000&date=2026-11-20');
    await expect(page.locator('[data-screen="Simulate"]')).toContainText('355 €');
    await page.waitForTimeout(1200);
    await expect(page.locator('[data-screen="Simulate"]')).toContainText('355 €');
  });

  test('a switch knob travels by transform and ends where the static design has it', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, FICTION, '/settings');
    const sw = page.getByRole('switch', { name: 'Sons et vibrations' });
    const knob = sw.locator('.knob');
    const x = () => knob.evaluate((el) => el.getBoundingClientRect().left);
    const on = await x();
    await sw.click();
    await page.waitForTimeout(600);
    expect(await x()).toBeLessThan(on - 20);
  });
});
