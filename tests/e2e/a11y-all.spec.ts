import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { FLOW_MAP } from '../../src/ui/app/flow-map';

// The phone is French, like in the group tests.
test.use({ locale: 'fr-FR' });

/**
 * Every screen of the flow map (flows.html), light and dark: axe (contrast, accessible names, landmarks...), every
 * interactive element at least 44x44 px, exactly one h1 and one main landmark.
 *
 * Known violations are marked with `FIXME` below (id -> what is wrong); each is a real defect to fix in src/, never a
 * rule that was weakened.
 */
const FIXME: Record<string, string> = {};

async function open(page: Page, id: string): Promise<void> {
  const f = FLOW_MAP[id]!;
  const today = f.today ? `&today=${f.today}` : '';
  await page.goto(`/?seed=${f.seed}${today}#${f.path}`);
  await expect(page.locator(`[data-screen="${f.screen}"]`)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Interactive elements smaller than 44 px (the touch target of a field is its whole box). */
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

for (const id of Object.keys(FLOW_MAP)) {
  for (const scheme of ['light', 'dark'] as const) {
    const run = FIXME[`${id}:${scheme}`] ? test.fixme : test;
    run(`${id} (${scheme}): accessibility`, async ({ page }) => {
      if (FIXME[`${id}:${scheme}`])
        test.info().annotations.push({ type: 'fixme', description: FIXME[`${id}:${scheme}`]! });
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, id);
      const axe = await new AxeBuilder({ page }).analyze();
      expect(
        axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
      expect(await smallTargets(page), 'targets under 44x44').toEqual([]);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('main, [role=main]')).toHaveCount(1);
    });
  }
}
