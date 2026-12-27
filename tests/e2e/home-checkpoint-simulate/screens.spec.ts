import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Every screen of the group, in the states of its mockups: it renders, has no accessibility violation in light and
 * dark, every touch target is at least 44 px, and nothing overflows horizontally (also with a longer pseudo-language
 * and with the root font enlarged to 125 %).
 */
interface Case {
  name: string;
  screen: string;
  seed: string;
  path: string;
  today?: string;
  /** Value of data-state, when the state is part of what the screen promises. */
  state?: string;
}

const CASES: Case[] = [
  { name: 'home', screen: 'Home', seed: 'fiction', path: '/home', state: 'normal' },
  {
    name: 'home, negative projected balance',
    screen: 'Home',
    seed: 'fiction-overdraft',
    path: '/home',
    today: '2026-11-20',
    state: 'negative risk',
  },
  {
    name: 'home, stale balance and backup',
    screen: 'Home',
    seed: 'fiction-stale',
    path: '/home',
    state: 'normal stale-balance stale-backup',
  },
  {
    name: 'home, first use',
    screen: 'Home',
    seed: 'fiction-no-provision',
    path: '/home',
    state: 'first',
  },
  { name: 'home, falling balances', screen: 'Home', seed: 'fiction-falling', path: '/home' },
  { name: 'today', screen: 'Today', seed: 'fiction', path: '/today' },
  {
    name: 'curve',
    screen: 'Curve',
    seed: 'fiction-overdraft',
    path: '/curve',
    today: '2026-11-20',
  },
  { name: 'curve, nothing at risk', screen: 'Curve', seed: 'fiction', path: '/curve?months=36' },
  {
    name: 'risky month',
    screen: 'RiskyMonth',
    seed: 'fiction-overdraft',
    path: '/risky-month/2026-11',
    today: '2026-11-20',
    state: 'risk',
  },
  {
    name: 'a month that is not at risk',
    screen: 'RiskyMonth',
    seed: 'fiction',
    path: '/risky-month/2026-12',
    state: 'ok',
  },
  { name: 'checkpoint', screen: 'Checkpoint', seed: 'fiction', path: '/checkpoint', state: 'new' },
  {
    name: 'checkpoint, filled',
    screen: 'Checkpoint',
    seed: 'fiction',
    path: '/checkpoint?amount=118450',
    state: 'new',
  },
  {
    name: 'checkpoint, less than 7 days after the previous',
    screen: 'Checkpoint',
    seed: 'fiction',
    path: '/checkpoint?amount=118450&date=2026-11-18',
    state: 'recent',
  },
  {
    name: 'operations not counted yet',
    screen: 'PendingOperations',
    seed: 'fiction',
    path: '/checkpoint/pending?amount=300000&date=2026-12-12&pending=0',
    today: '2026-12-12',
  },
  {
    name: 'confirm',
    screen: 'ConfirmBalance',
    seed: 'fiction',
    path: '/checkpoint/confirm?amount=1184000&date=2026-11-28',
  },
  {
    name: 'saved',
    screen: 'CheckpointSaved',
    seed: 'fiction',
    path: '/checkpoint/saved',
    state: 'rate',
  },
  {
    name: 'saved, first balance',
    screen: 'CheckpointSaved',
    seed: 'fiction-no-provision',
    path: '/checkpoint/saved',
    state: 'not-estimated',
  },
  {
    name: 'simulate, empty',
    screen: 'Simulate',
    seed: 'fiction',
    path: '/simulate',
    state: 'empty',
  },
  {
    name: 'simulate, yes',
    screen: 'Simulate',
    seed: 'fiction',
    path: '/simulate?amount=30000&date=2026-11-20',
    state: 'yes',
  },
  {
    name: 'simulate, tight',
    screen: 'Simulate',
    seed: 'fiction',
    path: '/simulate?amount=60000&date=2026-11-20',
    state: 'tight',
  },
  {
    name: 'simulate, no',
    screen: 'Simulate',
    seed: 'fiction',
    path: '/simulate?amount=70000&date=2026-11-20',
    state: 'no',
  },
  {
    name: 'simulate, no provision',
    screen: 'Simulate',
    seed: 'fiction-no-provision',
    path: '/simulate?amount=60000&date=2026-11-20',
    state: 'yes',
  },
  {
    name: 'spread',
    screen: 'SimulateSpread',
    seed: 'fiction',
    path: '/simulate/spread?amount=60000&date=2026-11-20',
    state: 'yes',
  },
];

async function open(page: Page, c: Case, extra = '') {
  const today = c.today ? `&today=${c.today}` : '';
  await page.goto(`/?seed=${c.seed}${today}${extra}#${c.path}`);
  await expect(page.locator(`[data-screen="${c.screen}"]`)).toBeVisible();
}

for (const c of CASES) {
  test.describe(c.name, () => {
    test('renders in the right state', async ({ page }) => {
      await open(page, c);
      if (c.state !== undefined)
        await expect(page.locator(`[data-screen="${c.screen}"]`)).toHaveAttribute(
          'data-state',
          c.state,
        );
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await page.locator('body').innerText()).not.toContain('⟦');
    });

    for (const scheme of ['light', 'dark'] as const) {
      test(`no accessibility violation (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, c);
        const r = await new AxeBuilder({ page }).analyze();
        expect(r.violations).toEqual([]);
      });
    }

    test('every touch target is at least 44 px', async ({ page }) => {
      await open(page, c);
      const small = await page.evaluate(() => {
        const out: string[] = [];
        const targets = document.querySelectorAll<HTMLElement>(
          'button, a[href], input:not([type=hidden]), [role=button], [role=slider]',
        );
        for (const el of targets) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          // The whole field is the target of a text input ("data-target" boxes), not the input itself.
          const box = (el.closest('[data-target]') ?? el).getBoundingClientRect();
          if (box.height < 43.5 || box.width < 43.5)
            out.push(
              `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 30)}" ${box.width}x${box.height}`,
            );
        }
        return out;
      });
      expect(small).toEqual([]);
    });

    for (const [label, setup] of [
      ['default', async () => undefined],
      [
        'longer texts (?lang=xx)',
        async (p: Page) => {
          await p.goto(`/?seed=${c.seed}&lang=xx${c.today ? `&today=${c.today}` : ''}#${c.path}`);
        },
      ],
      [
        'root font at 125 %',
        async (p: Page) => {
          await p.addStyleTag({ content: 'html { font-size: 125% !important; }' });
        },
      ],
    ] as const) {
      test(`no horizontal overflow (${label})`, async ({ page }) => {
        await open(page, c);
        await setup(page);
        await expect(page.locator(`[data-screen="${c.screen}"]`)).toBeVisible();
        const [scroll, width] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.clientWidth,
        ]);
        expect(scroll).toBeLessThanOrEqual(width);
      });
    }
  });
}
