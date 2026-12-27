import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Every screen of the group: it renders, has no accessibility violation in light and dark, has touch targets of
 * at least 44 px and does not scroll sideways, also with the pseudo-locale (+30 % text) and a 125 % root font.
 */
const SCREENS: { id: string; screen: string; seed: string; path: string; heading?: string }[] = [
  { id: 'ImportFichier', screen: 'ImportFile', seed: 'none', path: '/import/file?demo=sample' },
  { id: 'ImportFichier (empty)', screen: 'ImportFile', seed: 'none', path: '/import/file' },
  {
    id: 'ImportColonnes',
    screen: 'ImportColumns',
    seed: 'none',
    path: '/import/columns?demo=sample',
  },
  {
    id: 'ImportAnomalies',
    screen: 'ImportAnomalies',
    seed: 'none',
    path: '/import/anomalies?demo=sample',
  },
  { id: 'ImportTermine', screen: 'ImportDone', seed: 'none', path: '/import/done?demo=sample' },
  { id: 'RestaurerFichier', screen: 'RestoreFile', seed: 'none', path: '/restore?demo=valid' },
  { id: 'RestaurerFichier (empty)', screen: 'RestoreFile', seed: 'none', path: '/restore' },
  {
    id: 'RestaurerErreur',
    screen: 'RestoreError',
    seed: 'none',
    path: '/restore?demo=incompatible-error',
  },
  { id: 'ViveReglages', screen: 'Settings', seed: 'transfer-settings', path: '/settings' },
  {
    id: 'ViveReglages (stale backup)',
    screen: 'Settings',
    seed: 'fiction-stale',
    path: '/settings',
  },
  { id: 'ViveRevenus', screen: 'Incomes', seed: 'transfer-settings', path: '/settings/incomes' },
  {
    id: 'ViveFicheRevenu',
    screen: 'IncomeForm',
    seed: 'transfer-settings',
    path: '/settings/incomes/salary',
  },
  {
    id: 'Nouveau revenu',
    screen: 'IncomeForm',
    seed: 'transfer-settings',
    path: '/settings/incomes/new',
  },
  { id: 'ViveEvenements', screen: 'Events', seed: 'transfer-settings', path: '/settings/events' },
  {
    id: 'ViveEvenementNouveau',
    screen: 'EventForm',
    seed: 'transfer-settings',
    path: '/settings/events/new?name=D%C3%A9m%C3%A9nagement&items=new-rent',
  },
  {
    id: 'Modifier un événement',
    screen: 'EventForm',
    seed: 'transfer-settings',
    path: '/settings/events/moving',
  },
  {
    id: 'ViveScenarios',
    screen: 'Scenarios',
    seed: 'transfer-settings',
    path: '/settings/scenarios',
  },
  {
    id: 'ViveScenarioNouveau',
    screen: 'ScenarioForm',
    seed: 'transfer-settings',
    path: '/settings/scenarios/new?name=Sans%20voiture&remove=car,internet',
  },
  {
    id: 'Modifier un scénario',
    screen: 'ScenarioForm',
    seed: 'transfer-settings',
    path: '/settings/scenarios/no-car',
  },
];

async function open(page: Page, s: (typeof SCREENS)[number], extra = ''): Promise<void> {
  await page.goto(`/?seed=${s.seed}${extra}#${s.path}`);
  await expect(page.locator(`[data-screen="${s.screen}"]`)).toBeVisible();
  // Let the sample file load and the screen settle.
  await page.waitForTimeout(150);
}

async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    document
      .querySelectorAll<HTMLElement>(
        'button, [role=switch], [data-target], label:has(input[type=checkbox])',
      )
      .forEach((el) => {
        if (el.closest('dialog:not([open])')) return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        if (r.width < 43.5 || r.height < 43.5)
          out.push(
            `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(r.width)}×${Math.round(r.height)}`,
          );
      });
    return out;
  });
}

const overflows = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

for (const s of SCREENS) {
  test.describe(s.id, () => {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${scheme}: renders with one h1 and no accessibility violation`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, s);
        await expect(page.locator('h1')).toHaveCount(1);
        const r = await new AxeBuilder({ page }).analyze();
        expect(
          r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
        ).toEqual([]);
      });
    }

    test('every touch target is at least 44 px', async ({ page }) => {
      await open(page, s);
      expect(await smallTargets(page)).toEqual([]);
    });

    test('does not scroll sideways: normal, +30 % text, 125 % font', async ({ page }) => {
      await open(page, s);
      expect(await overflows(page)).toBe(false);
      await open(page, s, '&lang=xx');
      expect(await overflows(page)).toBe(false);
      expect(await smallTargets(page)).toEqual([]);
      await open(page, s);
      await page.addStyleTag({ content: 'html{font-size:125%}' });
      expect(await overflows(page)).toBe(false);
    });

    test('shows no missing message', async ({ page }) => {
      await open(page, s);
      expect(await page.locator('body').innerText()).not.toContain('⟦');
    });
  });
}
