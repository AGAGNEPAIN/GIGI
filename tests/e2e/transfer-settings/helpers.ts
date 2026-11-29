/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, type Page } from '@playwright/test';

/** Opens a path with a seed; `storage=local` keeps data in localStorage so a test can read what was saved. */
export async function open(
  page: Page,
  path: string,
  {
    seed = 'transfer-settings',
    today,
    local = true,
  }: { seed?: string; today?: string; local?: boolean } = {},
): Promise<void> {
  const params = [`seed=${seed}`];
  if (today) params.push(`today=${today}`);
  if (local) params.push('storage=local');
  await page.goto(`/?${params.join('&')}#${path}`);
  // A second call on the same page only changes the hash: reload so the screen starts afresh.
  await page.reload();
  await expect(page.locator('[data-screen]')).toBeVisible();
}

/** What the app stored under a key ("budget", "settings", "draft", "budget.prev"), or undefined. */
export async function stored<T = any>(page: Page, key: string): Promise<T | undefined> {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(`gigi:data:${k}`);
    return raw === null ? undefined : JSON.parse(raw);
  }, key);
}

/** Reaches a screen by its `data-screen` name. */
export const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);

/** Types an amount on the keypad of the open sheet (digits only). */
export async function typeOnKeypad(page: Page, digits: string): Promise<void> {
  for (const d of digits)
    await page.locator('dialog[open] .keypad button', { hasText: new RegExp(`^${d}$`) }).click();
}

/** Clears the amount of the open sheet (backspace until empty). */
export async function clearKeypad(page: Page): Promise<void> {
  const back = page.locator('dialog[open]').getByRole('button', { name: 'Effacer' });
  for (let i = 0; i < 12; i++) await back.click();
}

export const CSV_SIMPLE =
  'Libellé,Montant,Mois\nLoyer,800,2026-11\nÉlectricité,90,2026-11\nInternet,30,2026-11\n';
