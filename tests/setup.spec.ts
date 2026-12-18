import { expect, test, type Page } from '@playwright/test';
import { en } from '../src/i18n/en';

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const [format, station] of [
  ['single', 'solo'],
  ['qualification', 'solo'],
  ['training', 'solo'],
  ['single', 'start'],
  ['qualification', 'finish'],
  ['training', 'finish'],
] as const) {
  test(`${format} setup at the ${station} station`, async ({ page }) => {
    const solo = station === 'solo';
    const choose = (name: string) => page.getByRole('link', { name }).click();
    await page.goto('/');
    await choose(solo ? en.one : en.two);
    if (format !== 'training') await choose(en.race);
    await choose(en[format]);
    if (!solo) await choose(en[station]);

    await expect(page).toHaveURL(solo ? `/new/1/${format}` : `/new/2/${format}/${station}`);
    await expect(page.getByRole('heading', { name: en.details, level: 1 })).toBeVisible();
    await expect(page.getByLabel(en.name)).toBeVisible();
    await expect(page.locator('input[type=date]')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: '60 s' })).toBeChecked();
    await expect(page.getByRole('radio', { name: '30 s' })).not.toBeChecked();
    await expect(page.getByRole('radio', { name: en.custom })).not.toBeChecked();
    await expectNoOverflow(page);
  });
}

test('the one-phone hint fits below the activity choices without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/new/1');
  const hint = page.getByText(en.soloHint);
  await expect(hint).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(hint).toBeInViewport({ ratio: 1 });
});

test('Croatian stays selected after reloading on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Hrvatski' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hr');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Koliko mobitela?' })).toBeVisible();
  await expectNoOverflow(page);
});
