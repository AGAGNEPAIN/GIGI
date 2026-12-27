import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Locator } from '@playwright/test';

/** What the screens do: inputs, validation, saving, recalculation, persistence, navigation with the keyboard. */
const open = async (page: Page, seed: string, path: string, today?: string, extra = '') => {
  // A fresh document each time: the screens read their link when they open (a hash change alone keeps the old one).
  await page.goto('about:blank');
  await page.goto(`/?seed=${seed}${today ? `&today=${today}` : ''}${extra}#${path}`);
  await expect(page.locator('[data-screen]').first()).toBeVisible();
};
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const press = async (page: Page, keys: string) => {
  for (const k of keys) {
    const label =
      k === ',' ? 'Virgule' : k === '-' ? 'Signe moins' : k === '<' ? 'Effacer' : undefined;
    if (label) await page.getByRole('button', { name: label }).click();
    else await page.getByRole('button', { name: k, exact: true }).click();
  }
};
const field = (page: Page) => page.getByLabel('Solde actuel');

test.describe('home', () => {
  test('shows the figures of the engine, the badge and the buttons', async ({ page }) => {
    await open(page, 'fiction', '/home');
    const home = screen(page, 'Home');
    await expect(home.getByRole('heading', { name: 'Il vous reste' })).toBeVisible();
    await expect(home).toContainText('2 026 €');
    await expect(home).toContainText('à dépenser jusqu’au salaire du 28 déc.');
    await expect(home).toContainText('Soit environ 67 € par jour, d’après votre solde du 15 nov.');
    await expect(home).toContainText('Aucun mois à risque');
    await expect(home).toContainText('Point le plus bas');
    await expect(home).toContainText('779 €');
    await expect(home).toContainText('le 27 déc.');
    await expect(home).toContainText('Fin de mois');
    await expect(home).toContainText('2 925 €');
    await expect(home).toContainText('le 30 nov.');
    await expect(home).not.toContainText('Vie courante');
    await expect(home).toContainText('Novembre 2026');
    await expect(home).toContainText('Ce qui reste avant chaque salaire');
    await expect(
      home.getByRole('img', { name: /le plus bas de chaque mois : décembre 779 €?/ }),
    ).toBeVisible();
    await expect(home).toContainText('Le plus juste : 779 € en décembre. Ensuite, ça remonte.');
    await expect(home.getByRole('button', { name: 'Aujourd’hui' })).toBeVisible();
    await expect(home.getByRole('button', { name: /Voir la courbe/ })).toBeVisible();
  });

  test('the headline card opens the detail of its calculation', async ({ page }) => {
    await open(page, 'fiction', '/home');
    // Anywhere on the card, not only on the words "Voir le détail".
    await page.getByText('à dépenser jusqu’au salaire').click({ force: true });
    await expect(screen(page, 'Today').getByText('Reste à dépenser')).toBeVisible();
  });

  for (const width of [320, 390, 505, 900])
    test(`the coming months fill the card at ${width} px, and touching one shows its amount`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, 'fiction', '/home');
      const home = screen(page, 'Home');
      const chart = home.locator('.bars');
      await expect(chart.locator('path.bar')).toHaveCount(11);
      const box = (await chart.boundingBox())!;
      const last = (await chart.locator('path.bar').last().boundingBox())!;
      expect(last.x + last.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(last.x + last.width).toBeGreaterThan(box.x + box.width - box.width / 11);
      const second = { position: { x: (box.width * 1.5) / 11, y: 60 } };
      await chart.click(second);
      await expect(home).toContainText('Janvier : 861 € le 27 janv.');
      await chart.click(second);
      await expect(home).toContainText('Le plus juste : 779 €');
      expect((await chart.boundingBox())!.y).toBeCloseTo(box.y, 0);
    });

  test('falling balances: months below zero, and the same lowest point as the tile', async ({
    page,
  }) => {
    await open(page, 'fiction-falling', '/home');
    const home = screen(page, 'Home');
    await expect(home).toContainText('En baisse : de 779 € à − 703 € en octobre.');
    await expect(home).toContainText('le 27 oct.');
    await expect(home.locator('path.bar').last()).toHaveAttribute('fill', 'var(--coral)');
  });

  test('negative projected balance: coral card with a real minus, overdraft line, clickable risk badge', async ({
    page,
  }) => {
    await open(page, 'fiction-overdraft', '/home', '2026-11-20');
    const home = screen(page, 'Home');
    await expect(home).toContainText('− 575 €');
    await expect(home).toContainText('Découvert prévu avant le salaire du 1er déc.');
    // The overdraft is this month's: the bars start with the next one.
    await expect(home).toContainText('Le plus juste : 107 € en décembre.');
    await home.getByRole('button', { name: 'Mois à risque ›' }).click();
    await expect(page).toHaveURL(/#\/risky-month\/2026-11$/);
    await expect(screen(page, 'RiskyMonth')).toBeVisible();
  });

  test('first use: estimate banner and chip, no tiles, a prompt to enter the real balance', async ({
    page,
  }) => {
    await open(page, 'fiction-no-provision', '/home');
    const home = screen(page, 'Home');
    await expect(home).toContainText('Estimation sans dépenses non suivies.');
    await expect(home.getByText('Estimation', { exact: true })).toBeVisible();
    await expect(home).toContainText('Indiquez votre solde réel');
    await expect(home).not.toContainText('Point le plus bas');
    await expect(home.getByRole('button', { name: 'Estimation · Voir la courbe ›' })).toBeVisible();
  });

  test('stale balance and backup: banners with their actions', async ({ page }) => {
    await open(page, 'fiction-stale', '/home');
    const home = screen(page, 'Home');
    await expect(home).toContainText('Dernier solde il y a 41 jours : les prévisions s’éloignent.');
    await expect(home).toContainText('Dernière sauvegarde il y a 61 jours.');
    await expect(home).toContainText('Décembre 2026');
    await home.getByRole('button', { name: 'Mettre à jour', exact: true }).click();
    await expect(screen(page, 'Checkpoint')).toBeVisible();
  });

  test('no banner when the balance is recent', async ({ page }) => {
    await open(page, 'fiction', '/home');
    await expect(screen(page, 'Home')).not.toContainText('Dernière sauvegarde');
    await expect(screen(page, 'Home')).not.toContainText('prévisions s’éloignent');
  });

  test('the tab bar marks the current tab and the Simuler tab opens the simulation', async ({
    page,
  }) => {
    await open(page, 'fiction', '/home');
    await expect(page.getByRole('button', { name: 'Accueil' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByRole('button', { name: 'Simuler', exact: true }).click();
    await expect(screen(page, 'Simulate')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Simuler', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

test.describe('today', () => {
  /** The rows of the detail: label and amount as shown. */
  const detailRows = (today: Locator) =>
    today
      .locator('#today-detail dl > div')
      .evaluateAll((rows) =>
        rows.map((r) => [
          r.querySelector('dt')!.textContent!.trim(),
          r.querySelector('dd [aria-hidden]')!.textContent!.replace(/\s/g, ' ').trim(),
        ]),
      );

  test('shows what is left until the next income, the calculation on demand, and the next charges', async ({
    page,
  }) => {
    await open(page, 'fiction', '/today');
    const today = screen(page, 'Today');
    await expect(today.getByRole('heading', { name: 'Aujourd’hui' })).toBeVisible();
    await expect(today).toContainText('Sam. 28 nov.');
    await expect(today).toContainText('Il vous reste');
    await expect(today).toContainText('2 026 €');
    await expect(today).toContainText('à dépenser jusqu’au salaire du 28 déc.');
    await expect(today).toContainText('Soit environ 67 € par jour, d’après votre solde du 15 nov.');
    await expect(today.getByText('Reste à dépenser')).toBeHidden();
    await today.getByRole('button', { name: 'Voir le détail' }).click();
    await expect(today.getByText('Reste à dépenser')).toBeVisible();
    expect(await detailRows(today)).toEqual([
      ['Solde du jour (estimé)', '3 012 €'],
      ['Charges et épargne à venir', '− 986 €'],
      ['Reste à dépenser', '2 026 €'],
      ['dont dépenses courantes prévues', '291 €'],
      ['dont vie courante', '956 €'],
      ['dont en plus de vos prévisions', '779 €'],
    ]);
    await today.getByRole('button', { name: 'Masquer le détail' }).click();
    await expect(today.getByText('Reste à dépenser')).toBeHidden();
    await expect(today).toContainText('2 925 €');
    await expect(today).toContainText('Prochaines échéances');
    await expect(today).toContainText('Loyer ou crédit');
    await expect(today).toContainText('− 800 €');
    // The mockup lists the next four due dates.
    await expect(today.getByRole('listitem')).toHaveCount(4);
  });

  test('nothing left: 0 €, what is missing, and a warning', async ({ page }) => {
    await open(page, 'fiction-overdraft', '/today');
    const today = screen(page, 'Today');
    await expect(today).toContainText('passerait sous votre marge de sécurité');
    await expect(today).not.toContainText('par jour');
    await today.getByRole('button', { name: 'Voir le détail' }).click();
    const rows = await detailRows(today);
    expect(rows).toContainEqual(['Reste à dépenser', '− 142 €']);
    expect(rows).toContainEqual(['manque pour tenir vos prévisions', '− 575 €']);
  });

  test('the open detail passes axe and fits a small screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, 'fiction', '/today');
    await page.getByRole('button', { name: 'Voir le détail' }).click();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });

  test('without a provision it says the figure is less reliable', async ({ page }) => {
    await open(page, 'fiction-no-provision', '/today');
    await expect(screen(page, 'Today')).toContainText('ne sont pas encore estimées');
  });

  test('goes back home and to the table', async ({ page }) => {
    await open(page, 'fiction', '/today');
    await page.getByRole('button', { name: 'Accueil' }).first().click();
    await expect(screen(page, 'Home')).toBeVisible();
  });
});

test.describe('curve', () => {
  test('12, 24 or 36 months: the selector changes the curve', async ({ page }) => {
    await open(page, 'fiction', '/curve');
    const curve = screen(page, 'Curve');
    const pressed = (name: string) => curve.getByRole('button', { name, exact: true });
    await expect(pressed('12 mois')).toHaveAttribute('aria-pressed', 'true');
    await expect(curve.getByRole('img')).toHaveAttribute('aria-label', /sur 12 mois/);
    await pressed('24 mois').click();
    await expect(pressed('24 mois')).toHaveAttribute('aria-pressed', 'true');
    await expect(pressed('12 mois')).toHaveAttribute('aria-pressed', 'false');
    await expect(curve.getByRole('img')).toHaveAttribute('aria-label', /sur 24 mois/);
    await pressed('36 mois').click();
    await expect(curve.getByRole('img')).toHaveAttribute('aria-label', /sur 36 mois/);
    await expect(curve).toContainText('Aucun mois à risque sur 36 mois.');
  });

  test('the cursor is a keyboard slider with a spoken value', async ({ page }) => {
    await open(page, 'fiction-overdraft', '/curve', '2026-11-20');
    const slider = page.getByRole('slider', { name: 'Date du curseur' });
    // Opens on the lowest point: 30 Nov, below zero.
    await expect(slider).toHaveAttribute(
      'aria-valuetext',
      /^30 novembre : solde de moins 575\s€, sous zéro$/,
    );
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', /^2 décembre : solde de \d/);
    await expect(slider).not.toHaveAttribute('aria-valuetext', /sous zéro/);
    await page.keyboard.press('Home');
    await expect(slider).toHaveAttribute(
      'aria-valuetext',
      /^20 novembre : solde de moins \d+\s€, sous zéro$/,
    );
    await page.keyboard.press('End');
    await expect(slider).toHaveAttribute('aria-valuetext', /^31 octobre : solde de \d/);
    // The curve's own description follows the cursor.
    await expect(screen(page, 'Curve').getByRole('img')).toHaveAttribute(
      'aria-label',
      /Le curseur est au 31 octobre/,
    );
  });

  test('pressing or dragging along the curve reads the day and its balance; the lowest point stays marked', async ({
    page,
  }) => {
    await open(page, 'fiction-overdraft', '/curve', '2026-11-20');
    const curve = screen(page, 'Curve');
    const slider = page.getByRole('slider', { name: 'Date du curseur' });
    const chart = curve.locator('.chart.scrub svg');
    const live = curve.locator('p[aria-live]');
    // Idle: one marker (the cursor on the lowest point), nothing announced.
    await expect(chart.locator('circle')).toHaveCount(1);
    await expect(live).toHaveText('');
    const box = (await chart.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 2, y);
    await page.mouse.down();
    await expect(slider).toHaveAttribute('aria-valuetext', /^2[0-3] novembre : solde de/);
    await page.mouse.move(box.x + box.width * 0.5, y, { steps: 6 });
    const middle = await slider.getAttribute('aria-valuetext');
    expect(middle).not.toMatch(/^2[0-3] novembre/);
    await page.mouse.move(box.x + box.width - 2, y, { steps: 6 });
    await page.mouse.up();
    await expect(slider).toHaveAttribute('aria-valuetext', /^\d+ \S+ : solde de \d/);
    // The cursor stays where the finger left it; the lowest point keeps its own marker.
    await expect(chart.locator('circle')).toHaveCount(2);
    await expect(live).toContainText('solde de');
  });

  test('the vertical range fits the curve: no zero line or "Sous zéro" zone far above zero, both when it nears zero', async ({
    page,
  }) => {
    const zone = 'svg rect[fill="var(--negative-zone)"]';
    await open(page, 'fiction-envelope', '/curve', '2026-11-28');
    const curve = screen(page, 'Curve');
    await expect(curve.locator('.chart svg')).toBeVisible();
    await expect(curve.locator(zone)).toHaveCount(0);
    await expect(curve.locator('.chart svg')).not.toContainText('Sous zéro');
    await expect(curve.locator('.chart svg text', { hasText: /^0\s?€$/ })).toHaveCount(0);
    // The curve uses the height of the chart: its line spans most of the drawing.
    const spans = await curve.locator('.chart svg path.draw').evaluate((el) => {
      const b = (el as SVGGraphicsElement).getBBox();
      const svg = (el as SVGElement).ownerSVGElement!;
      return b.height / svg.viewBox.baseVal.height;
    });
    expect(spans).toBeGreaterThan(0.6);
    await open(page, 'fiction-overdraft', '/curve', '2026-11-20');
    await expect(screen(page, 'Curve').locator(zone)).toHaveCount(1);
    await expect(screen(page, 'Curve').locator('.chart svg')).toContainText('Sous zéro');
  });

  test('keyboard: arrow keys move the cursor and the new value is announced', async ({ page }) => {
    await open(page, 'fiction-overdraft', '/curve', '2026-11-20');
    const curve = screen(page, 'Curve');
    const slider = page.getByRole('slider', { name: 'Date du curseur' });
    const live = curve.locator('p[aria-live="polite"]');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(live).toContainText('1er décembre : solde de');
    await page.keyboard.press('ArrowLeft');
    await expect(live).toContainText('30 novembre : solde de moins 575');
    await expect(live).toContainText('point le plus bas');
  });

  test('the cursor stays on its day when the period changes', async ({ page }) => {
    await open(page, 'fiction', '/curve');
    const slider = page.getByRole('slider', { name: 'Date du curseur' });
    await slider.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    const before = await slider.getAttribute('aria-valuetext');
    await screen(page, 'Curve').getByRole('button', { name: '36 mois' }).click();
    await expect(slider).toHaveAttribute('aria-valuetext', before!);
  });

  test('lists the risky month and opens its detail', async ({ page }) => {
    await open(page, 'fiction-overdraft', '/curve', '2026-11-20');
    const curve = screen(page, 'Curve');
    await expect(curve).toContainText('Dernier solde : 15 nov.');
    await expect(curve).toContainText('Point le plus bas : − 575 € le 30 nov.');
    await expect(curve).toContainText('Sous zéro');
    await expect(curve).toContainText('Aucun autre mois à risque sur 12 mois.');
    await curve.getByRole('button', { name: /Novembre 2026/ }).click();
    await expect(page).toHaveURL(/#\/risky-month\/2026-11$/);
    await expect(screen(page, 'RiskyMonth')).toBeVisible();
  });

  test('the period can be chosen in the link', async ({ page }) => {
    await open(page, 'fiction', '/curve?months=24');
    await expect(screen(page, 'Curve').getByRole('button', { name: '24 mois' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

test.describe('risky month', () => {
  test('explains why: last balance, charges, untracked spending', async ({ page }) => {
    await open(page, 'fiction-overdraft', '/risky-month/2026-11', '2026-11-20');
    const r = screen(page, 'RiskyMonth');
    await expect(r.getByRole('heading', { name: 'Novembre 2026' })).toBeVisible();
    await expect(r).toContainText('Mois à risque');
    await expect(r).toContainText('Point le plus bas');
    await expect(r).toContainText('− 575 €');
    await expect(r).toContainText('le 30 nov., juste avant le salaire du 1er déc.');
    await expect(r).toContainText('Pourquoi ce mois est à risque');
    await expect(r).toContainText('Solde du 15 nov.');
    await expect(r).toContainText('100 €');
    await expect(r).toContainText('Prélèvements restants');
    await expect(r).toContainText('− 179,95 €');
    await expect(r).toContainText('Dépenses non suivies (15 j)');
    await expect(r).toContainText('− 495 €');
    await expect(r).toContainText('Calcul basé sur 33 € par jour de dépenses non suivies.');
  });

  test('names the income received before the low point', async ({ page }) => {
    await open(page, 'fiction', '/risky-month/2026-12');
    const r = screen(page, 'RiskyMonth');
    await expect(r).toContainText('Salaire du 28 nov.');
    await expect(r).toContainText('+ 2 400 €');
    await expect(r).toContainText('Détail de ce mois');
    await expect(r).not.toContainText('Pourquoi ce mois est à risque');
  });

  test('a month outside the forecast says so and offers the way back', async ({ page }) => {
    await open(page, 'fiction', '/risky-month/2019-01');
    await expect(screen(page, 'RiskyMonth')).toContainText(
      'Ce mois n’est pas dans la période prévue.',
    );
    await page.getByRole('button', { name: 'Courbe' }).first().click();
    await expect(screen(page, 'Curve')).toBeVisible();
  });

  test('the two buttons lead to the balance and to the simulation', async ({ page }) => {
    await open(page, 'fiction-overdraft', '/risky-month/2026-11', '2026-11-20');
    await page.getByRole('button', { name: 'Puis-je me le permettre ?' }).click();
    await expect(screen(page, 'Simulate')).toBeVisible();
  });
});

test.describe('checkpoint', () => {
  test('the keypad types an amount with decimals, a minus and an eraser', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint');
    await expect(field(page)).toHaveValue('');
    await press(page, '1184,50');
    await expect(field(page)).toHaveValue('1 184,50');
    await press(page, '<<<');
    await expect(field(page)).toHaveValue('1 184');
    await press(page, '-');
    await expect(field(page)).toHaveValue('-1 184');
    await press(page, '-');
    await expect(field(page)).toHaveValue('1 184');
  });

  test('accepts typing too, with spaces and a dot', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint');
    await field(page).fill('2 500.5');
    await field(page).blur();
    await expect(field(page)).toHaveValue('2 500,5');
  });

  test('shows today’s date, can change it, and the hint about negative balances', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint');
    const cp = screen(page, 'Checkpoint');
    await expect(cp).toContainText('Aujourd’hui · 28 nov.');
    await expect(cp).toContainText('Un solde négatif est possible : utilisez la touche « − ».');
    await cp.getByRole('button', { name: 'Modifier' }).click();
    const sheet = page.getByRole('dialog', { name: 'Date du solde' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: '20', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(cp).toContainText('20 nov.');
    await expect(cp).not.toContainText('Aujourd’hui · ');
  });

  test('refuses an empty amount and a date in the future, with a message', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint');
    const cp = screen(page, 'Checkpoint');
    await cp.getByRole('button', { name: 'Valider mon solde' }).click();
    await expect(cp.getByRole('alert')).toHaveText('Saisissez un montant.');
    await expect(cp).toBeVisible();
    await press(page, '500');
    await expect(cp.getByRole('alert')).toBeHidden();
    await cp.getByRole('button', { name: 'Modifier' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '29', exact: true }).click();
    await cp.getByRole('button', { name: 'Valider mon solde' }).click();
    await expect(cp.getByRole('alert')).toHaveText(
      'Choisissez une date qui n’est pas dans le futur.',
    );
    expect(new URL(page.url()).hash).toBe('#/checkpoint');
  });

  test('"Annuler" goes home without saving', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=301100');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(screen(page, 'Home')).toBeVisible();
    await expect(screen(page, 'Home')).toContainText('d’après votre solde du 15 nov.');
  });

  test('a consistent balance is saved, shown in the history and kept after a reload', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint', undefined, '&storage=local');
    await press(page, '3011');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toBeVisible();
    await expect(saved.getByRole('heading', { name: 'Solde enregistré' })).toBeVisible();
    await expect(saved).toContainText('3 011 € au 28 nov.');
    await expect(saved.getByRole('listitem')).toHaveCount(3);
    await expect(saved.getByRole('listitem').first()).toContainText('3 011 €');
    await page.reload();
    await expect(screen(page, 'CheckpointSaved').getByRole('listitem')).toHaveCount(3);
    await page.getByRole('button', { name: 'Voir mes prévisions' }).click();
    await expect(screen(page, 'Home')).toContainText('d’après votre solde du 28 nov.');
  });

  test('saved: learns the untracked spending from the history (33 € a day)', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toContainText('Ce que GIGI a appris');
    await expect(saved).toContainText('33 €');
    await expect(saved).toContainText('par jour');
    await expect(saved.getByText('Dépenses non suivies estimées : 33 € par jour')).toBeAttached();
    await expect(saved).toContainText('Historique de vos soldes');
    await expect(saved.getByRole('listitem')).toHaveCount(2);
  });

  test('cents are kept: 1 184,50 €', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=118450&date=2026-11-24');
    await expect(field(page)).toHaveValue('1 184,50');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    // 24 Nov is 9 days after the last balance and close to what was expected: no confirmation.
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toBeVisible();
    await expect(saved).toContainText('1 184,50 € au 24 nov.');
  });

  test('a very different balance asks for confirmation, side by side with the expected one', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=1184000');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const confirm = screen(page, 'ConfirmBalance');
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('heading', { name: 'Ce solde est-il correct ?' })).toBeVisible();
    await expect(confirm).toContainText('Solde attendu');
    await expect(confirm).toContainText('3 440,71 €');
    await expect(confirm).toContainText('le 28 nov.');
    await expect(confirm).toContainText('Solde saisi');
    await expect(confirm).toContainText('11 840 €');
    await expect(confirm).toContainText('+ 8 399,29 € d’écart');
    // Nothing is saved yet.
    expect(await page.evaluate(() => location.hash)).toContain(
      '/checkpoint/confirm?amount=1184000&date=2026-11-28',
    );
  });

  test('"Non, je corrige" goes back with the amount filled in; "Oui" saves it', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/confirm?amount=1184000&date=2026-11-28');
    await page.getByRole('button', { name: 'Non, je corrige' }).click();
    await expect(screen(page, 'Checkpoint')).toBeVisible();
    await expect(field(page)).toHaveValue('11 840');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(screen(page, 'ConfirmBalance')).toBeVisible();
    await page.getByRole('button', { name: 'Oui, ce solde est correct' }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toContainText('11 840 € au 28 nov.');
    await expect(saved.getByRole('listitem')).toHaveCount(3);
  });

  test('a balance too low is also questioned (typing mistake in the other direction)', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=-500000');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(screen(page, 'ConfirmBalance')).toBeVisible();
    await expect(screen(page, 'ConfirmBalance')).toContainText('− 5 000 €');
  });

  test('confirm without anything to confirm goes back to the form', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/confirm');
    await expect(screen(page, 'Checkpoint')).toBeVisible();
  });

  test('less than 7 days after the previous balance: the message, then it is saved without confirmation', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=118450&date=2026-11-18');
    const cp = screen(page, 'Checkpoint');
    await expect(cp).toHaveAttribute('data-state', 'recent');
    await expect(cp).toContainText('Votre dernier solde date d’il y a 3 jours.');
    await expect(cp).toContainText('pris en compte avec le suivant');
    await expect(cp).not.toContainText('Un solde négatif est possible');
    await cp.getByRole('button', { name: 'Valider mon solde' }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toBeVisible();
    await expect(saved).toContainText('Pris en compte avec le suivant');
  });

  test('the message is not shown when the date is 7 days or more after the previous one', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?date=2026-11-22');
    await expect(screen(page, 'Checkpoint')).toHaveAttribute('data-state', 'new');
  });

  test('first balance with no earlier one is saved without confirmation', async ({ page }) => {
    await open(page, 'fiction-no-provision', '/checkpoint?amount=500000&date=2026-11-28');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
  });
});

test.describe('operations the bank has not counted yet', () => {
  const pending = (page: Page) => screen(page, 'PendingOperations');
  const answer = (page: Page, label: string, text: string) =>
    page
      .getByRole('group', { name: `${label} : déjà passé ?` })
      .getByRole('button', { name: text, exact: true });
  const submit = (page: Page) => page.getByRole('button', { name: 'Valider mon solde' }).click();
  const save = (page: Page) =>
    page.getByRole('button', { name: 'Enregistrer', exact: true }).click();

  test('nothing planned in the last days: no question', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=118450&date=2026-11-24');
    await submit(page);
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
  });

  test('a late rent is taken off what is left, asked again next time, and until it went through', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=300000', '2026-12-06', '&storage=local');
    await submit(page);
    await expect(pending(page)).toContainText('Loyer ou crédit');
    await expect(pending(page)).toContainText('Date prévue : hier, 5 déc.');
    await expect(pending(page)).toContainText('Tout est déjà passé');
    await expect(answer(page, 'Loyer ou crédit', 'Oui')).toHaveAttribute('aria-pressed', 'true');
    await answer(page, 'Loyer ou crédit', 'Pas encore').click();
    await expect(pending(page)).toContainText('800 € encore à débiter, déjà déduits');
    await save(page);
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
    await page.goto('about:blank');
    await page.goto('/?seed=fiction&today=2026-12-06&storage=local#/today?detail=1');
    await expect(screen(page, 'Today')).toContainText('Loyer ou crédit');
    // Nine days later the rent is still asked about, whatever its date.
    await page.goto('about:blank');
    await page.goto('/?seed=fiction&today=2026-12-15&storage=local#/checkpoint?amount=200000');
    await submit(page);
    await expect(pending(page)).toContainText('Loyer ou crédit');
    await expect(pending(page)).toContainText('Date prévue : 5 déc.');
    await expect(pending(page)).toContainText('Assurance auto');
  });

  test('a salary not received yet explains the balance: saved without confirmation', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint?amount=90000');
    await submit(page);
    await answer(page, 'Salaire', 'Pas encore').click();
    await expect(pending(page)).toContainText('2 400 € encore à recevoir');
    await save(page);
    await expect(screen(page, 'CheckpointSaved')).toBeVisible();
    await page.getByRole('button', { name: 'Voir mes prévisions' }).click();
    await expect(screen(page, 'Home')).toContainText('jusqu’au salaire du 29 nov.');
    // Editing the balance finds the answer again.
    await page.goBack();
    await page.getByRole('button', { name: 'Modifier le solde du 28 novembre' }).click();
    await submit(page);
    await expect(answer(page, 'Salaire', 'Pas encore')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the answers survive the confirmation and the way back', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=1184000');
    await submit(page);
    await answer(page, 'Salaire', 'Pas encore').click();
    await save(page);
    await expect(screen(page, 'ConfirmBalance')).toContainText('1 040,71 €');
    await page.getByRole('button', { name: 'Non, je corrige' }).click();
    await submit(page);
    await expect(answer(page, 'Salaire', 'Pas encore')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(field(page)).toHaveValue(/^11.840$/);
  });

  test('opened without a balance: back to the form', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/pending');
    await expect(screen(page, 'Checkpoint')).toBeVisible();
  });
});

test.describe('history: edit and delete', () => {
  test('edit opens the balance filled in; saving replaces it, nothing is added', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await page.getByRole('button', { name: 'Modifier le solde du 15 novembre' }).click();
    const cp = screen(page, 'Checkpoint');
    await expect(cp).toHaveAttribute('data-state', 'edit');
    await expect(field(page)).toHaveValue('1 200');
    await expect(cp).toContainText('15 nov.');
    await press(page, '<<');
    await press(page, '50');
    await expect(field(page)).toHaveValue('1 250');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved.getByRole('listitem')).toHaveCount(2);
    await expect(saved.getByRole('listitem').first()).toContainText('1 250 €');
    await expect(saved.getByRole('listitem').first()).toContainText('15 nov. 2026');
    await expect(saved).not.toContainText('1 200 €');
  });

  test('editing a balance does not compare it with itself (no "less than 7 days" message)', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await page.getByRole('button', { name: 'Modifier le solde du 15 novembre' }).click();
    await expect(screen(page, 'Checkpoint')).not.toContainText('Votre dernier solde date');
  });

  test('delete asks first; cancelling keeps the balance', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await page.getByRole('button', { name: 'Supprimer le solde du 15 octobre' }).click();
    const sheet = page.getByRole('dialog', { name: 'Supprimer ce solde ?' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText(
      'Les prévisions sont recalculées sans ce solde. Les mois clôturés ne changent pas.',
    );
    await sheet.getByRole('button', { name: 'Annuler' }).click();
    await expect(sheet).toBeHidden();
    await expect(screen(page, 'CheckpointSaved').getByRole('listitem')).toHaveCount(2);
  });

  test('delete recalculates everything: without the earlier balance no untracked spending is estimated', async ({
    page,
  }) => {
    await open(page, 'fiction', '/checkpoint/saved');
    await expect(screen(page, 'CheckpointSaved')).toContainText('33 €');
    await page.getByRole('button', { name: 'Supprimer le solde du 15 octobre' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved.getByRole('listitem')).toHaveCount(1);
    await expect(saved).toContainText('Aucune dépense non suivie n’est encore estimée');
    await expect(saved).toContainText('Gardez au moins un solde');
    // The last balance cannot be deleted.
    await expect(saved.getByRole('button', { name: /Supprimer le solde/ })).toHaveCount(0);
    // And the forecast follows: the home screen no longer has a provision.
    await page.getByRole('button', { name: 'Voir mes prévisions' }).click();
    await expect(screen(page, 'Home')).toContainText('Estimation sans dépenses non suivies.');
  });

  test('a first balance alone cannot be deleted', async ({ page }) => {
    await open(page, 'fiction-no-provision', '/checkpoint/saved');
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved.getByRole('button', { name: /Modifier le solde/ })).toHaveCount(1);
    await expect(saved.getByRole('button', { name: /Supprimer le solde/ })).toHaveCount(0);
  });
});

test.describe('simulate', () => {
  test('each amount gives its verdict, the lowest balance and the provision used', async ({
    page,
  }) => {
    for (const [amount, verdict, title, low] of [
      [30000, 'yes', 'Oui', '355 €'],
      [60000, 'tight', 'Oui, mais juste', '55 €'],
      [70000, 'no', 'Non', '− 45 €'],
    ] as const) {
      await open(page, 'fiction', `/simulate?amount=${amount}&date=2026-11-20`);
      const sim = screen(page, 'Simulate');
      await expect(sim).toHaveAttribute('data-state', verdict);
      const card = sim.getByRole('group', { name: title, exact: true });
      await expect(card).toBeVisible();
      await expect(card).toContainText('Plus bas :');
      await expect(card).toContainText(low);
      await expect(card).toContainText('le 27 nov.');
      await expect(sim).toContainText('Calcul basé sur 33 € par jour de dépenses non suivies.');
      await expect(sim.getByRole('img', { name: /Deux courbes du 20 nov\. au/ })).toBeVisible();
      await expect(sim.getByText('Sans l’achat')).toBeVisible();
      await expect(sim.getByText('Avec l’achat')).toBeVisible();
    }
  });

  test('"no": the first day it passes, and the way to spread the purchase', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=70000&date=2026-11-20');
    const sim = screen(page, 'Simulate');
    await expect(sim).toContainText('Ça passe à partir du 28 nov.');
    await sim.getByRole('button', { name: 'Étaler l’achat' }).click();
    await expect(screen(page, 'SimulateSpread')).toBeVisible();
  });

  test('"tight": the low-margin warning; "yes": nothing to fix', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=60000&date=2026-11-20');
    await expect(screen(page, 'Simulate')).toContainText(
      'Marge faible : un imprévu suffirait à passer sous zéro.',
    );
    await expect(
      screen(page, 'Simulate').getByRole('button', { name: 'Étaler l’achat' }),
    ).toBeVisible();
    await open(page, 'fiction', '/simulate?amount=30000&date=2026-11-20');
    await expect(screen(page, 'Simulate')).toContainText('confortablement positif');
    await expect(
      screen(page, 'Simulate').getByRole('button', { name: 'Étaler l’achat' }),
    ).toHaveCount(0);
  });

  test('"Pour que ça passe": a "no" proposes installments and a later day, each opens that alternative', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?amount=70000&date=2026-11-20');
    const advice = screen(page, 'Simulate').getByRole('region', { name: 'Pour que ça passe' });
    await expect(advice).toBeVisible();
    const spread = advice.getByRole('button', { name: /Étaler sur 3 mois/ });
    const later = advice.getByRole('button', { name: /Acheter le 28 déc\./ });
    await expect(spread).toContainText('environ 233,34 € par mois');
    for (const b of [spread, later])
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await later.click();
    await expect(page.getByLabel('Montant')).toHaveValue('700');
    await expect(screen(page, 'Simulate')).toHaveAttribute('data-state', 'yes');
    expect(new URL(page.url()).hash).toBe('#/simulate?amount=70000&date=2026-12-28');
    await open(page, 'fiction', '/simulate?amount=70000&date=2026-11-20');
    await screen(page, 'Simulate')
      .getByRole('button', { name: /Étaler sur 3 mois/ })
      .click();
    const sp = screen(page, 'SimulateSpread');
    await expect(sp).toHaveAttribute('data-state', 'yes');
    await expect(sp.getByRole('button', { name: /^3\s*mois/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('"Pour que ça passe": a "tight" proposes a way out, a "yes" nothing', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=60000&date=2026-11-20');
    await expect(
      screen(page, 'Simulate').getByRole('button', { name: /Étaler sur 2 mois/ }),
    ).toBeVisible();
    await open(page, 'fiction', '/simulate?amount=30000&date=2026-11-20');
    await expect(screen(page, 'Simulate').getByText('Pour que ça passe')).toHaveCount(0);
  });

  test('"Pour que ça passe": a number of installments out of the usual choices is shown and selected', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate/spread?amount=79100&date=2026-11-20&installments=5');
    const sp = screen(page, 'SimulateSpread');
    await expect(sp.getByRole('button', { name: /^5\s*mois/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      sp.getByRole('group', { name: 'Nombre de mensualités' }).getByRole('button'),
    ).toHaveCount(5);
  });

  test('without a provision: "Résultat moins fiable" instead of the provision line', async ({
    page,
  }) => {
    await open(page, 'fiction-no-provision', '/simulate?amount=60000&date=2026-11-20');
    const sim = screen(page, 'Simulate');
    await expect(sim).toContainText('Résultat moins fiable.');
    await expect(sim).toContainText('saisissez un second solde dans un mois');
    await expect(sim).not.toContainText('Calcul basé sur');
  });

  test('typing an amount updates the verdict as you type; clearing it empties the result', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?date=2026-11-20');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    await expect(sim).toContainText('Comment lire le verdict');
    const amount = page.getByLabel('Montant');
    await amount.fill('300');
    await expect(sim).toHaveAttribute('data-state', 'yes');
    await amount.fill('600');
    await expect(sim).toHaveAttribute('data-state', 'tight');
    await amount.fill('700,50');
    await expect(sim).toHaveAttribute('data-state', 'no');
    await amount.fill('abc');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    await amount.fill('');
    await expect(sim).toHaveAttribute('data-state', 'empty');
  });

  test('empty form: how to read the verdict, what passes today, and quick amounts that fill the field', async ({
    page,
  }) => {
    await open(page, 'fiction-envelope', '/simulate', '2026-11-28');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    await expect(sim.getByRole('heading', { name: 'Comment lire le verdict' })).toBeVisible();
    const line = sim.getByText(/^Jusqu’à .* passent aujourd’hui\.$/);
    await expect(line).toBeVisible();
    // The figure is exact: that amount gives "yes", one more euro does not.
    const text = (await line.textContent())!;
    const max = Number(text.replace(/[^\d]/g, ''));
    expect(max).toBeGreaterThan(0);
    const amount = page.getByLabel('Montant');
    await amount.fill(String(max));
    await expect(sim).toHaveAttribute('data-state', 'yes');
    await amount.fill(String(max + 1));
    await expect(sim).not.toHaveAttribute('data-state', 'yes');
    await amount.fill('');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    // Quick amounts: six targets of at least 44 px; one tap fills the amount and shows the verdict.
    const group = sim.getByRole('group', { name: 'Choix rapides' });
    await expect(group.getByRole('button')).toHaveCount(6);
    for (const b of await group.getByRole('button').all())
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await group.getByRole('button', { name: '50 €', exact: true }).click();
    await expect(amount).toHaveValue(/50/);
    await expect(sim).not.toHaveAttribute('data-state', 'empty');
    await expect(sim.getByRole('group', { name: 'Choix rapides' })).toHaveCount(0);
  });

  test('changing the date changes the result: the same purchase on salary day only just passes', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?amount=70000&date=2026-11-20');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'no');
    await sim.getByRole('button', { name: /Date/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Date de la dépense' });
    await sheet.getByRole('button', { name: '28', exact: true }).click();
    await expect(sim.getByRole('button', { name: /Date/ })).toContainText('28 nov.');
    await expect(sim).toHaveAttribute('data-state', 'tight');
  });

  test('the frequency control: once, every month, spread', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=10000&date=2026-11-20');
    const sim = screen(page, 'Simulate');
    const once = sim.getByRole('button', { name: 'Une fois', exact: true });
    const monthly = sim.getByRole('button', { name: 'Chaque mois', exact: true });
    await expect(once).toHaveAttribute('aria-pressed', 'true');
    const low = async () =>
      (await sim.getByRole('group', { name: /Oui|Non/ }).innerText()).replace(/\s+/g, ' ');
    const single = await low();
    await monthly.click();
    await expect(monthly).toHaveAttribute('aria-pressed', 'true');
    await expect(once).toHaveAttribute('aria-pressed', 'false');
    expect(await low()).not.toBe(single);
    await sim.getByRole('button', { name: 'Étalé', exact: true }).click();
    await expect(screen(page, 'SimulateSpread')).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#/simulate/spread?amount=10000&date=2026-11-20');
  });

  test('"Étalé" without an amount asks for one and stays', async ({ page }) => {
    await open(page, 'fiction', '/simulate');
    await page.getByRole('button', { name: 'Étalé', exact: true }).click();
    await expect(screen(page, 'Simulate')).toContainText('Saisissez d’abord un montant.');
    await expect(page.getByRole('button', { name: 'Une fois', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('"Ajouter comme poste" carries the purchase to the new item screen, saves nothing', async ({
    page,
  }) => {
    await open(
      page,
      'fiction',
      '/simulate?amount=70000&date=2026-11-20',
      undefined,
      '&storage=local',
    );
    await page.getByRole('button', { name: 'Chaque mois' }).click();
    await page.getByRole('button', { name: 'Ajouter comme poste' }).click();
    expect(new URL(page.url()).hash).toBe(
      '#/items/new?amount=70000&date=2026-11-20&mode=recurring',
    );
    // The simulation is throwaway: the budget is the same as before.
    await page.goto('/?seed=fiction&storage=local#/checkpoint/saved');
    await expect(screen(page, 'CheckpointSaved').getByRole('listitem')).toHaveCount(2);
  });

  test('a bad amount or date in the link is ignored', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=abc&date=2026-02-30');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'empty');
    await expect(sim.getByRole('button', { name: /Date/ })).toContainText('28 nov.');
  });
});

test.describe('spread', () => {
  test('2, 3, 4 or 6 monthly installments: the choice changes the plan, the verdict and the curve', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate/spread?amount=60000&date=2026-11-20');
    const sp = screen(page, 'SimulateSpread');
    await expect(sp.getByRole('heading', { name: 'Étaler l’achat' })).toBeVisible();
    await expect(sp).toContainText('Achat de 600 € le 20 nov. réparti en mensualités égales.');
    const choice = (n: number) =>
      sp
        .getByRole('group', { name: 'Nombre de mensualités' })
        .getByRole('button', { name: new RegExp(`^${n}\\s*mois`) });
    await expect(choice(3)).toHaveAttribute('aria-pressed', 'true');
    await expect(sp).toContainText('3 mensualités de');
    await expect(sp).toContainText('200 €');
    await expect(sp.getByRole('img')).toHaveAttribute('aria-label', /Avec un étalement sur 3 mois/);
    for (const [n, part] of [
      [2, '300 €'],
      [4, '150 €'],
      [6, '100 €'],
    ] as const) {
      await choice(n).click();
      await expect(choice(n)).toHaveAttribute('aria-pressed', 'true');
      await expect(choice(3)).toHaveAttribute('aria-pressed', 'false');
      await expect(sp).toContainText(`${n} mensualités de`);
      await expect(sp).toContainText(part);
      await expect(sp.getByRole('img')).toHaveAttribute(
        'aria-label',
        new RegExp(`étalement sur ${n} mois`),
      );
    }
  });

  test('a milder verdict than the single payment: 700 € is "no", spread over 3 months it passes', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?amount=70000&date=2026-11-20');
    await expect(screen(page, 'Simulate')).toHaveAttribute('data-state', 'no');
    await open(page, 'fiction', '/simulate/spread?amount=70000&date=2026-11-20');
    await expect(screen(page, 'SimulateSpread')).toHaveAttribute('data-state', 'yes');
  });

  test('cents that do not divide evenly are said to be approximate', async ({ page }) => {
    await open(page, 'fiction', '/simulate/spread?amount=10000&date=2026-11-20');
    await expect(screen(page, 'SimulateSpread')).toContainText('3 mensualités d’environ');
  });

  test('"Ajouter comme poste étalé" carries the plan; "Simuler" goes back with the same purchase', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate/spread?amount=60000&date=2026-11-20');
    await page.getByRole('button', { name: '4 mois' }).click();
    await page.getByRole('button', { name: 'Ajouter comme poste étalé' }).click();
    expect(new URL(page.url()).hash).toBe(
      '#/items/new?amount=60000&date=2026-11-20&mode=spread&installments=4',
    );
    await open(page, 'fiction', '/simulate/spread?amount=60000&date=2026-11-20');
    await page.getByRole('button', { name: 'Simuler', exact: true }).first().click();
    await expect(screen(page, 'Simulate')).toBeVisible();
    await expect(page.getByLabel('Montant')).toHaveValue('600');
  });

  test('without an amount it asks for one', async ({ page }) => {
    await open(page, 'fiction', '/simulate/spread');
    await expect(screen(page, 'SimulateSpread')).toContainText('Saisissez d’abord un montant.');
  });
});

test.describe('without any balance', () => {
  test('home, today and curve stay usable and point to the balance', async ({ page }) => {
    await open(page, 'fiction-no-balance', '/home');
    const home = screen(page, 'Home');
    await expect(home).toHaveAttribute('data-state', 'no-balance');
    await expect(home.getByRole('heading', { name: 'Indiquez votre solde réel' })).toBeVisible();
    await home.getByRole('button', { name: 'Mettre à jour mon solde' }).click();
    await expect(screen(page, 'Checkpoint')).toBeVisible();
    await open(page, 'fiction-no-balance', '/today');
    await expect(screen(page, 'Today')).toHaveAttribute('data-state', 'no-balance');
    await open(page, 'fiction-no-balance', '/curve');
    await expect(screen(page, 'Curve')).toContainText('Indiquez un solde pour voir la courbe.');
    await open(page, 'fiction-no-balance', '/simulate?amount=10000');
    await expect(screen(page, 'Simulate')).toHaveAttribute('data-state', 'empty');
  });

  test('the first balance can be saved on an empty history', async ({ page }) => {
    await open(page, 'fiction-no-balance', '/checkpoint?amount=250000');
    await page.getByRole('button', { name: 'Valider mon solde' }).click();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = screen(page, 'CheckpointSaved');
    await expect(saved).toBeVisible();
    await expect(saved.getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Voir mes prévisions' }).click();
    await expect(screen(page, 'Home')).toContainText('Estimation sans dépenses non suivies.');
  });
});

test.describe('review fixes', () => {
  test('a purchase beyond the forecast gives a message, never a verdict', async ({ page }) => {
    await open(page, 'fiction', '/simulate?amount=30000&date=2028-01-15');
    const sim = screen(page, 'Simulate');
    await expect(sim).toHaveAttribute('data-state', 'out-of-range');
    await expect(sim).toContainText('dépasse la période prévue');
  });

  test('a purchase dated before the last balance shows the day it is counted on', async ({
    page,
  }) => {
    await open(page, 'fiction', '/simulate?amount=30000&date=2026-11-10');
    await expect(screen(page, 'Simulate')).toContainText('Compté le 16 nov.');
  });

  test('a balance on a day that already has one warns before saving', async ({ page }) => {
    await open(page, 'fiction', '/checkpoint?amount=100000&date=2026-11-15');
    await expect(screen(page, 'Checkpoint')).toContainText('Vous avez déjà un solde à cette date');
  });

  test('a stale balance older than 13 months still shows the home figures and the banner', async ({
    page,
  }) => {
    await open(page, 'fiction', '/home', '2028-03-01');
    const home = screen(page, 'Home');
    await expect(home).not.toHaveAttribute('data-state', 'no-balance');
    await expect(home).toContainText('Il vous reste');
    await expect(home).toContainText('les prévisions s’éloignent');
  });

  test('a malformed month in the path is "not found", not a crash', async ({ page }) => {
    await open(page, 'fiction', '/risky-month/%E0%A4%A');
    await expect(screen(page, 'RiskyMonth')).toHaveAttribute('data-state', 'not-found');
  });
});
