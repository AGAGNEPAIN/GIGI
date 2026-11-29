import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export type Scheme = 'light' | 'dark';

/** Opens a screen of the test build: `seed`, fixed "today", system colour scheme, optional pseudo-locale. */
export async function openScreen(
  page: Page,
  path: string,
  opts: { seed?: string; scheme?: Scheme; lang?: string; storage?: 'local'; today?: string } = {},
): Promise<void> {
  await page.emulateMedia({ colorScheme: opts.scheme ?? 'light' });
  const q = new URLSearchParams({ seed: opts.seed ?? 'fiction' });
  if (opts.lang) q.set('lang', opts.lang);
  if (opts.storage) q.set('storage', opts.storage);
  if (opts.today) q.set('today', opts.today);
  await page.goto(`/?${q.toString()}#${path}`);
  await expect(page.locator('[data-screen]')).toBeVisible();
}

export async function expectNoAxeViolation(page: Page): Promise<void> {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
    [],
  );
}

/** Every button, switch and field box on screen is at least 44 px (closed sheets are not on screen). */
export async function expectTargetsBigEnough(page: Page): Promise<void> {
  const small = await page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll<HTMLElement>('button, [role=switch], [data-target]').forEach((el) => {
      if (el.closest('dialog:not([open])')) return;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5)
        out.push(
          `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(r.width)}×${Math.round(r.height)}`,
        );
    });
    return out;
  });
  expect(small).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
}

export const largeText = (page: Page) =>
  page.addStyleTag({ content: 'html { font-size: 125% !important; }' });

/** The text of the whole screen, with non-breaking spaces turned into plain ones. */
export async function screenText(page: Page): Promise<string> {
  return (await page.locator('[data-screen]').innerText()).replace(/[\u00a0\u202f]/g, ' ');
}
