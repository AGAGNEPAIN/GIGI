import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolation,
  expectNoSidewaysScroll,
  expectTargetsBigEnough,
  largeText,
  openScreen,
  type Scheme,
} from './helpers';

const PATH = '/settings/categories';
const SEED = { seed: 'table-categories' };
const edit = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Modifier la catégorie ${name},`) });
const move = (page: Page, item: string) =>
  page.getByRole('button', { name: `Changer la catégorie de ${item}` });
const dialog = (page: Page) => page.getByRole('dialog');

for (const scheme of ['light', 'dark'] as Scheme[])
  test(`categories, ${scheme}: list and sheets are accessible`, async ({ page }) => {
    await openScreen(page, PATH, { ...SEED, scheme });
    await expect(page.getByRole('heading', { level: 1, name: 'Catégories' })).toBeVisible();
    await expect(edit(page, 'Logement')).toHaveAccessibleName(/2 postes$/);
    await expect(edit(page, 'Assurances')).toHaveAccessibleName(/1 poste$/);
    await expectNoAxeViolation(page);
    await expectTargetsBigEnough(page);
    await expectNoSidewaysScroll(page);
    for (const open of [
      edit(page, 'Logement'),
      move(page, 'Internet'),
      page.getByRole('button', { name: 'Nouvelle catégorie' }),
    ]) {
      await open.click();
      await expect(dialog(page)).toBeVisible();
      await expectNoAxeViolation(page);
      await expectTargetsBigEnough(page);
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toBeHidden();
    }
  });

test('from the settings: rename a category, seen in the table and after a reload', async ({
  page,
}) => {
  await openScreen(page, '/settings', { ...SEED, storage: 'local' });
  await page.getByRole('button', { name: /^Catégories/ }).click();
  await edit(page, 'Logement').click();
  await dialog(page).getByLabel('Nom').fill('Maison');
  await dialog(page).getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(edit(page, 'Maison')).toHaveAccessibleName(/2 postes$/);
  await expect(edit(page, 'Logement')).toHaveCount(0);
  await page.reload();
  await expect(edit(page, 'Maison')).toBeVisible();
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page.locator('[data-screen="Settings"]')).toBeVisible();
  await page.getByRole('button', { name: 'Tableau' }).click();
  await expect(page.getByRole('button', { name: /^Maison/ })).toBeVisible();
});

test('from the table and back; a name already taken gathers the two categories', async ({
  page,
}) => {
  await openScreen(page, '/table', SEED);
  await page.getByRole('button', { name: 'Gérer les catégories' }).click();
  await edit(page, 'Assurances').click();
  await dialog(page).getByLabel('Nom').fill('logement');
  await expect(dialog(page)).toContainText('« Logement » existe déjà');
  await dialog(page).getByRole('button', { name: 'Réunir les deux' }).click();
  await expect(edit(page, 'Logement')).toHaveAccessibleName(/3 postes$/);
  await expect(edit(page, 'Assurances')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page.locator('[data-screen="Table"]')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Logement/ })).toContainText('3 postes');
});

test('a charge changes category', async ({ page }) => {
  await openScreen(page, PATH, SEED);
  await move(page, 'Internet').click();
  await expect(dialog(page).getByRole('button', { name: 'Abonnements' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog(page).getByRole('button', { name: 'Télécom' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(edit(page, 'Télécom')).toHaveAccessibleName(/1 poste$/);
  await expect(edit(page, 'Abonnements')).toHaveAccessibleName(/1 poste$/);
});

test('a deleted category leaves its charges in "Autre", which cannot be deleted', async ({
  page,
}) => {
  await openScreen(page, PATH, SEED);
  await edit(page, 'Logement').click();
  await expect(dialog(page)).toContainText('Ses postes ne sont pas supprimés');
  await dialog(page).getByRole('button', { name: 'Supprimer la catégorie' }).click();
  await expect(edit(page, 'Autre')).toHaveAccessibleName(/2 postes$/);
  await expect(move(page, 'Loyer ou crédit')).toBeVisible();
  await edit(page, 'Autre').click();
  await expect(dialog(page).getByLabel('Nom')).toHaveValue('Autre');
  await expect(dialog(page).getByRole('button', { name: /Supprimer/ })).toHaveCount(0);
});

test('a new category starts with the charges put in it', async ({ page }) => {
  await openScreen(page, PATH, SEED);
  await page.getByRole('button', { name: 'Nouvelle catégorie' }).click();
  const create = dialog(page).getByRole('button', { name: 'Créer la catégorie' });
  await expect(create).toBeDisabled();
  await dialog(page).getByLabel('Nom').fill('Voiture');
  await expect(create).toBeDisabled();
  await dialog(page)
    .getByRole('checkbox', { name: /Assurance auto/ })
    .check();
  await create.click();
  await expect(edit(page, 'Voiture')).toHaveAccessibleName(/1 poste$/);
  await expect(edit(page, 'Assurances')).toHaveCount(0);
});

test('pseudo-locale, long names and 125 % text do not overflow', async ({ page }) => {
  await openScreen(page, PATH, { seed: 'table-long', lang: 'xx' });
  await largeText(page);
  await expectNoSidewaysScroll(page);
  await expectTargetsBigEnough(page);
});
