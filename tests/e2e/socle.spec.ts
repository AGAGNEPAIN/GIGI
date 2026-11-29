import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const theme of ['clair', 'sombre']) {
  test(`le socle s'affiche en 390×844, thème ${theme}, sans violation d'accessibilité`, async ({
    page,
  }) => {
    await page.goto(`/?theme=${theme}`);
    await expect(page.getByRole('heading', { name: 'GIGI' })).toBeVisible();
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([390, 844]);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe(theme === 'sombre' ? 'rgb(20, 18, 31)' : 'rgb(241, 236, 255)');
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations).toEqual([]);
  });
}
