import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const [scheme, bg] of [
  ['light', 'rgb(241, 236, 255)'],
  ['dark', 'rgb(20, 18, 31)'],
] as const) {
  test(`foundation 390×844, system preference ${scheme}, no accessibility violation`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/?seed=fiction#/home');
    await expect(page.locator('[data-screen]')).toBeVisible();
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([390, 844]);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(bg);
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations).toEqual([]);
  });
}

test('every text token stays readable in dark mode (axe contrast)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/#/catalog');
  await page.evaluate(() => {
    for (const t of ['--text-secondary', '--violet-text']) {
      const p = document.createElement('p');
      p.textContent = `Text ${t}`;
      p.style.cssText = `color:var(${t});background:var(--card);margin:0;padding:8px`;
      document.body.append(p);
    }
  });
  const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  expect(r.violations).toEqual([]);
});
