import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const [scheme, fond] of [
  ['light', 'rgb(241, 236, 255)'],
  ['dark', 'rgb(20, 18, 31)'],
] as const) {
  test(`socle 390×844, préférence système ${scheme}, sans violation d'accessibilité`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'GIGI' })).toBeVisible();
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([390, 844]);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(fond);
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations).toEqual([]);
  });
}

test('tous les jetons de texte restent lisibles en sombre (contraste axe)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.evaluate(() => {
    for (const j of ['--texte-secondaire', '--violet-texte']) {
      const p = document.createElement('p');
      p.textContent = `Texte ${j}`;
      p.style.cssText = `color:var(${j});background:var(--carte);margin:0;padding:8px`;
      document.body.append(p);
    }
  });
  const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  expect(r.violations).toEqual([]);
});
