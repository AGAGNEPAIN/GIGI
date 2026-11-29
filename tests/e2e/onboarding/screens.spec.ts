import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// The phone is French: the proposed language, currency and number format follow it.
test.use({ locale: 'fr-FR' });

/**
 * Every onboarding screen: it renders with one h1, has no accessibility violation in light and dark, every touch
 * target is at least 44 px, and nothing overflows horizontally (normal, pseudo-locale with 30 % longer texts, and a
 * 125 % root font size).
 */
const SCREENS: { name: string; screen: string; seed: string; path: string }[] = [
  { name: 'welcome', screen: 'Welcome', seed: 'none', path: '/start' },
  { name: 'resume', screen: 'ResumeDraft', seed: 'draft', path: '/start' },
  { name: 'intro 1', screen: 'Intro1', seed: 'none', path: '/onboarding/intro/1' },
  { name: 'intro 2', screen: 'Intro2', seed: 'none', path: '/onboarding/intro/2' },
  { name: 'intro 3', screen: 'Intro3', seed: 'none', path: '/onboarding/intro/3' },
  {
    name: 'language',
    screen: 'OnboardingLanguage',
    seed: 'onboarding-full',
    path: '/onboarding/language',
  },
  { name: 'lock', screen: 'OnboardingLock', seed: 'onboarding-full', path: '/onboarding/lock' },
  {
    name: 'balance',
    screen: 'OnboardingBalance',
    seed: 'onboarding-full',
    path: '/onboarding/balance',
  },
  {
    name: 'income',
    screen: 'OnboardingIncome',
    seed: 'onboarding-full',
    path: '/onboarding/income',
  },
  {
    name: 'month start',
    screen: 'OnboardingMonthStart',
    seed: 'onboarding-full',
    path: '/onboarding/month-start',
  },
  {
    name: 'fixed charges',
    screen: 'OnboardingFixedCharges',
    seed: 'onboarding-full',
    path: '/onboarding/fixed-charges',
  },
  {
    name: 'variable',
    screen: 'OnboardingVariable',
    seed: 'onboarding-full',
    path: '/onboarding/variable',
  },
  { name: 'loans', screen: 'OnboardingLoans', seed: 'onboarding-full', path: '/onboarding/loans' },
  {
    name: 'annual',
    screen: 'OnboardingAnnual',
    seed: 'onboarding-full',
    path: '/onboarding/annual',
  },
  {
    name: 'sharing',
    screen: 'OnboardingSharing',
    seed: 'onboarding-full',
    path: '/onboarding/sharing',
  },
  {
    name: 'provision',
    screen: 'OnboardingProvision',
    seed: 'onboarding-full',
    path: '/onboarding/provision',
  },
  {
    name: 'reminder',
    screen: 'OnboardingReminder',
    seed: 'onboarding-full',
    path: '/onboarding/reminder',
  },
  {
    name: 'review',
    screen: 'OnboardingReview',
    seed: 'onboarding-full',
    path: '/onboarding/review',
  },
  { name: 'empty income', screen: 'OnboardingIncome', seed: 'none', path: '/onboarding/income' },
  {
    name: 'empty fixed charges',
    screen: 'OnboardingFixedCharges',
    seed: 'none',
    path: '/onboarding/fixed-charges',
  },
  { name: 'empty review', screen: 'OnboardingReview', seed: 'none', path: '/onboarding/review' },
];

async function open(page: Page, seed: string, path: string, extra = ''): Promise<void> {
  await page.goto(`/?seed=${seed}&today=2026-11-28${extra}#${path}`);
}

/** Interactive elements smaller than 44 px (the touch target of a field is its whole box). */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sel =
      'button, [role=radio], [role=switch], a[href], input:not([type=checkbox]), label:has(> input[type=checkbox])';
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

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const s of SCREENS) {
  test.describe(`screen ${s.name}`, () => {
    test('renders with one heading, 390 px wide', async ({ page }) => {
      await open(page, s.seed, s.path);
      await expect(page.locator(`[data-screen="${s.screen}"]`)).toBeVisible();
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await page.evaluate(() => innerWidth)).toBe(390);
    });

    for (const scheme of ['light', 'dark'] as const) {
      test(`no accessibility violation (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, s.seed, s.path);
        await expect(page.locator(`[data-screen="${s.screen}"]`)).toBeVisible();
        const result = await new AxeBuilder({ page }).analyze();
        expect(result.violations).toEqual([]);
      });
    }

    test('touch targets are at least 44 px', async ({ page }) => {
      await open(page, s.seed, s.path);
      await expect(page.locator(`[data-screen="${s.screen}"]`)).toBeVisible();
      expect(await smallTargets(page)).toEqual([]);
    });

    test('does not overflow horizontally, also with longer texts and 125 % text', async ({
      page,
    }) => {
      await open(page, s.seed, s.path);
      await expect(page.locator(`[data-screen="${s.screen}"]`)).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await open(page, s.seed, s.path, '&lang=xx');
      await expect(page.locator(`[data-screen="${s.screen}"]`)).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.addStyleTag({ content: 'html { font-size: 125% }' });
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  });
}

test.describe('open sheets', () => {
  for (const scheme of ['light', 'dark'] as const)
    test(`the entry sheet has no accessibility violation and big enough targets (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, 'none', '/onboarding/income');
      await page.getByRole('button', { name: '+ Ajouter un revenu' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      expect(await smallTargets(page)).toEqual([]);
    });

  test('the option and day sheets have no accessibility violation', async ({ page }) => {
    await open(page, 'onboarding-full', '/onboarding/language');
    await page.getByRole('button', { name: /^Format des nombres/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await open(page, 'onboarding-full', '/onboarding/reminder');
    await page.reload();
    await page.getByRole('button', { name: /^Le/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await smallTargets(page)).toEqual([]);
  });
});
