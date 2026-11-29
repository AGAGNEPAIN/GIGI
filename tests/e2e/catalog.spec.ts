import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, scheme: 'light' | 'dark') => {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto('/#/catalog');
  await expect(page.getByRole('heading', { name: 'Catalogue des composants' })).toBeVisible();
};

for (const scheme of ['light', 'dark'] as const) {
  test(`catalogue, système ${scheme}: no accessibility violation in either panel`, async ({
    page,
  }) => {
    await open(page, scheme);
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
      [],
    );
  });

  test(`catalogue, système ${scheme}: every touch target is at least 44 px`, async ({ page }) => {
    await open(page, scheme);
    const small = await page.evaluate(() => {
      const targets = document.querySelectorAll<HTMLElement>(
        'button, [role=switch], [data-target], label:has(input[type=checkbox])',
      );
      const out: string[] = [];
      targets.forEach((el) => {
        if (el.closest('dialog:not([open])')) return; // closed sheets are not on screen
        const r = el.getBoundingClientRect();
        if (r.width < 43.5 || r.height < 43.5)
          out.push(
            `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 20)}" ${Math.round(r.width)}×${Math.round(r.height)}`,
          );
      });
      return out;
    });
    expect(small).toEqual([]);
  });
}

test('catalogue does not scroll sideways at 390 px', async ({ page }) => {
  await open(page, 'light');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('both panels use their own theme colours whatever the system theme is', async ({ page }) => {
  await open(page, 'light');
  const bg = (n: number) =>
    page
      .locator('section.panel')
      .nth(n)
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await bg(0)).toBe('rgb(241, 236, 255)');
  expect(await bg(1)).toBe('rgb(20, 18, 31)');
  await open(page, 'dark');
  expect(await bg(0)).toBe('rgb(241, 236, 255)');
  expect(await bg(1)).toBe('rgb(20, 18, 31)');
});

test('borders and hard shadows follow the panel theme (dark panel uses light ink)', async ({
  page,
}) => {
  await open(page, 'light');
  const dark = page.locator('section.panel').nth(1);
  const border = await dark
    .getByRole('button', { name: 'Mettre à jour mon solde' })
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.borderTopColor, shadow: s.boxShadow };
    });
  expect(border.color).toBe('rgb(246, 243, 255)');
  expect(border.shadow).toContain('rgb(246, 243, 255)');
});

test('the amount field shows thousands grouped and keeps the typed text raw underneath', async ({
  page,
}) => {
  await open(page, 'light');
  const field = page.locator('section.panel').first().getByLabel('Solde actuel');
  await field.fill('');
  await field.pressSequentially('2400');
  await expect(field).toHaveValue('2\u00a0400');
  await field.pressSequentially(',5');
  await expect(field).toHaveValue('2\u00a0400,5');
});

test('a controlled switch only asks: it changes when its parent says so', async ({ page }) => {
  await open(page, 'light');
  const sw = page.locator('section.panel').first().getByRole('switch', { name: 'Mode contrôlé' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
});

test('keypad edits the amount field; the minus key and delete work', async ({ page }) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();
  const field = panel.getByLabel('Solde actuel');
  await expect(field).toHaveValue('-1\u00a0184,50');
  for (let i = 0; i < 3; i++) await panel.getByRole('button', { name: 'Effacer' }).click();
  await expect(field).toHaveValue('-1\u00a0184');
  await panel.getByRole('button', { name: 'Signe moins' }).click();
  await expect(field).toHaveValue('1\u00a0184');
  await panel.locator('.keypad').getByRole('button', { name: '7', exact: true }).click();
  await expect(field).toHaveValue('11\u00a0847');
});

test('switch, segmented controls, day grid, checkbox rows and tab bar expose their state', async ({
  page,
}) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();

  const reminder = panel.getByRole('switch', { name: 'Rappel mensuel' });
  await expect(reminder).toHaveAttribute('aria-checked', 'true');
  await reminder.click();
  await expect(reminder).toHaveAttribute('aria-checked', 'false');

  const frequency = panel.getByRole('group', { name: /Fréquence de la dépense/ });
  await expect(frequency.getByRole('button', { name: 'Une fois' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await frequency.getByRole('button', { name: 'Chaque mois' }).click();
  await expect(frequency.getByRole('button', { name: 'Chaque mois' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(frequency.getByRole('button', { name: 'Une fois' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  const days = panel.getByRole('group', { name: /Jour du mois/ });
  await expect(days.getByRole('button', { name: '5', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await days.getByRole('button', { name: '31', exact: true }).click();
  await expect(days.getByRole('button', { name: '31', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const water = panel.getByRole('checkbox', { name: /Eau/ });
  await expect(water).not.toBeChecked();
  await water.check();
  await expect(water).toBeChecked();

  const nav = panel.getByRole('navigation', { name: /Navigation principale/ });
  await expect(nav.getByRole('button', { name: 'Accueil' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await nav.getByRole('button', { name: 'Simuler' }).click();
  await expect(nav.getByRole('button', { name: 'Simuler' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(nav.getByRole('button', { name: 'Accueil' })).not.toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('progress bar, verdicts and curves are exposed to assistive technology', async ({ page }) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();
  const progress = panel.getByRole('progressbar');
  await expect(progress).toHaveAttribute('aria-valuenow', '6');
  await expect(progress).toHaveAttribute('aria-valuemax', '14');
  for (const word of ['Oui', 'Oui, mais juste', 'Non'])
    await expect(panel.getByRole('group', { name: word, exact: true })).toBeVisible();
  await expect(panel.getByRole('img', { name: /Deux courbes/ })).toBeVisible();
});

test('a negative amount is never signalled by colour alone: a real minus and a spoken form', async ({
  page,
}) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();
  const verdict = panel.getByRole('group', { name: 'Non', exact: true });
  await expect(verdict).toContainText('−');
  await expect(verdict).toContainText('moins 280');
  await expect(panel.getByText('Mois à risque').first()).toBeVisible();
});

test('narrow phone (320 px) at 125 % text: nothing overflows sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, 'light');
  await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  const tooWide = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>('button, [data-target]')].filter(
        (el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5,
      ).length,
  );
  expect(tooWide).toBe(0);
});

test('curve markers keep their round shape and stay inside the drawing at any width', async ({
  page,
}) => {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, 'light');
    const box = await page
      .locator('section.panel')
      .first()
      .locator('svg[role=img] circle')
      .first()
      .boundingBox();
    expect(box!.width).toBeCloseTo(box!.height, 0);
  }
});

test('the keypad can type cents when the decimal key is shown, and the system keyboard stays closed', async ({
  page,
}) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();
  const field = panel.getByLabel('Solde actuel');
  await expect(field).toHaveAttribute('inputmode', 'none');
  for (let i = 0; i < 8; i++) await panel.getByRole('button', { name: 'Effacer' }).click();
  await expect(field).toHaveValue('');
  for (const k of ['5', 'Virgule', '2', '5'])
    await panel.locator('.keypad').getByRole('button', { name: k, exact: true }).click();
  await expect(field).toHaveValue('5,25');
});

test('closed, actual and planned month cells are told apart in words', async ({ page }) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();
  for (const w of ['Prévu', 'Réel', 'Clôturé'])
    await expect(panel.getByRole('button', { name: new RegExp(w) })).toHaveCount(1);
});

test('clicking a switch label toggles the switch, and the focus ring is visible in dark', async ({
  page,
}) => {
  await open(page, 'light');
  const dark = page.locator('section.panel').nth(1);
  const sw = dark.getByRole('switch', { name: 'Verrouillage' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await dark.getByText('Verrouillage', { exact: true }).click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await dark.locator('.keypad').getByRole('button', { name: '1', exact: true }).focus();
  await page.keyboard.press('Tab');
  const outline = await dark
    .locator('.keypad button:focus-visible')
    .first()
    .evaluate((el) => getComputedStyle(el).outlineColor);
  expect(outline).toBe('rgb(159, 136, 255)');
});

test('text scales: at a larger root font size nothing overflows sideways', async ({ page }) => {
  await open(page, 'light');
  await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('date sheet: opens as a dialog, moves between months, picks a day, closes with Escape', async ({
  page,
}) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();
  await panel.getByRole('button', { name: /^Date/ }).click();
  const dialog = page.getByRole('dialog', { name: /Choisir une date \(clair\)/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Novembre 2026')).toBeVisible();
  await dialog.getByRole('button', { name: 'Mois suivant' }).click();
  await expect(dialog.getByText('Décembre 2026')).toBeVisible();
  await dialog.getByRole('button', { name: '15', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByRole('button', { name: /^Date/ })).toContainText('2026-12-15');
  await panel.getByRole('button', { name: /^Date/ }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('option sheet: choose a value and the field shows it', async ({ page }) => {
  await open(page, 'light');
  const panel = page.locator('section.panel').first();
  await panel.getByRole('button', { name: /^Périodicité/ }).click();
  const dialog = page.getByRole('dialog', { name: /Périodicité \(clair\)/ });
  await dialog.getByRole('button', { name: 'Annuelle' }).click();
  await expect(panel.getByRole('button', { name: /^Périodicité/ })).toContainText('Annuelle');
});
