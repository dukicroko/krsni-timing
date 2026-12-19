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

test('Done dismisses event fields and only the create button saves', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/api/races', (route) => {
    requests.push(route.request().method());
    return route.fulfill({ status: 503 });
  });
  await page.goto('/new/1/single');
  const name = page.getByLabel(en.name);
  const create = page.getByRole('button', { name: en.create });
  await expect(name).toHaveAttribute('enterkeyhint', 'done');
  await expect(name).toHaveAttribute('autocomplete', 'off');
  await name.fill('Šuma DH');
  await name.press('Enter');
  await expect(name).not.toBeFocused();
  await expect(name).toHaveValue('Šuma DH');

  // A virtual keyboard can submit directly without firing a key event.
  await name.focus();
  await page.locator('form').evaluate((form: HTMLFormElement) => form.requestSubmit());
  await expect(name).not.toBeFocused();

  await page.getByText(en.custom, { exact: true }).click();
  const seconds = page.getByLabel(en.seconds);
  await seconds.fill('45');
  await seconds.press('Enter');
  await expect(seconds).not.toBeFocused();
  await expect(seconds).toHaveValue('45');
  expect(requests).toEqual([]);

  await create.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(en.failed);
  expect(requests).toEqual(['POST']);
});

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
