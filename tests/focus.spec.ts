import { expect, test } from '@playwright/test';
import { en } from '../src/i18n/en';

test('route focus stays invisible while keyboard focus highlights controls', async ({ page }) => {
  const main = page.getByRole('main');
  async function expectRouteFocus() {
    await expect(main).toBeFocused();
    await expect(main).toHaveCSS('outline-style', 'none');
  }

  await page.goto('/');
  await expectRouteFocus();
  await page.reload();
  await expectRouteFocus();

  await page.keyboard.press('Tab');
  const firstChoice = main.getByRole('link', { name: en.one });
  await expect(firstChoice).toBeFocused();
  await expect(firstChoice).toHaveCSS('outline-style', 'solid');

  await page.goto('/join#001234');
  await expectRouteFocus();
  await page.keyboard.press('Tab'); // Back link
  await page.keyboard.press('Tab');
  const code = page.getByLabel(en.joinCode);
  await expect(code).toHaveAttribute('inputmode', 'numeric');
  await expect(code).toHaveValue('001234');
  await expect(code).toBeFocused();
  await expect(code).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  const join = page.getByRole('button', { name: en.joinAction });
  await expect(join).toBeFocused();
  await expect(join).toHaveCSS('outline-style', 'solid');
});

test('existing station links still fill in their original code', async ({ page }) => {
  await page.goto('/join#ABCD2345');
  await expect(page.getByLabel(en.legacyCode)).toHaveValue('ABCD2345');
  await expect(page.getByRole('button', { name: en.joinAction })).toBeEnabled();
});
