import { expect, test, type Page } from '@playwright/test';
import { en } from '../src/i18n/en';
import { hr } from '../src/i18n/hr';

test.use({ permissions: ['clipboard-write', 'clipboard-read'] });

async function createInvite(page: Page, station: 'start' | 'finish') {
  await page.goto('/new/2/single/' + station);
  await page.getByLabel(en.name).fill('Station invite ' + crypto.randomUUID().slice(0, 8));
  await page.getByRole('button', { name: en.create }).click();
  await expect(page.getByText(en.saved)).toBeVisible();
  const pin = await page.getByRole('status', { name: en.joinCode }).innerText();
  expect(pin).toMatch(/^\d{3} \d{3}$/);
  return new URL('/join#' + pin.replace(' ', ''), page.url()).href;
}

test.afterEach(async ({ page }) => {
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: en.remove }).click();
  await expect(page).toHaveURL('/races');
});

test('only confirming PIN replacement changes the invitation', async ({ page }) => {
  const first = await createInvite(page, 'start');
  const pin = page.getByRole('status', { name: en.joinCode });
  const original = await pin.innerText();
  const rotate = page.getByRole('button', { name: en.rotatePin });
  page.once('dialog', (dialog) => dialog.dismiss());
  await rotate.click();
  await expect(pin).toHaveText(original);
  page.once('dialog', (dialog) => dialog.accept());
  await rotate.click();
  await expect(page.getByText(en.pinChanged)).toBeVisible();
  await expect(pin).not.toHaveText(original);
  const replacement = await pin.innerText();
  await page.reload();
  await expect(pin).toHaveText(replacement);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
  });
  await page.getByRole('button', { name: en.shareLink }).click();
  await expect(page.getByText(en.copied)).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).not.toBe(first);
  expect(link).toBe(new URL('/join#' + replacement.replace(' ', ''), page.url()).href);
});

test('Start can copy the organizer code and share the Finish invite without it', async ({
  page,
}) => {
  const link = await createInvite(page, 'start');
  await expect(page.getByText(en.inviteFinish)).toBeVisible();
  await expect(page.getByText(en.manualJoin)).toBeVisible();
  await expect(page.getByText(en.rememberCode)).toBeVisible();
  const copy = page.getByRole('button', { name: en.copyCode });
  await expect(copy).toHaveCount(0);
  await page.getByRole('button', { name: en.revealCode }).click();
  const privateCode = await page.getByRole('status', { name: en.organizerCode }).innerText();
  await copy.click();
  await expect(page.getByText(en.codeCopied)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(privateCode);

  // Capture what would go to the phone's share sheet without sending a message.
  await page.evaluate(() => {
    navigator.share = async (data) => sessionStorage.setItem('share', JSON.stringify(data));
  });
  await page.getByRole('button', { name: en.shareLink }).click();
  const title = 'Kršni Timing by Gaserska Škola';
  await expect(page).toHaveTitle(title);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
  const shared = await page.evaluate(() => sessionStorage.getItem('share'));
  expect(JSON.parse(shared ?? 'null')).toEqual({ title, url: link });

  const preview = page.getByRole('button', { name: en.enlargeQr });
  await preview.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(en.scanFinish)).toBeVisible();
  await expect(dialog.getByText(en.finish, { exact: true })).toHaveCount(0);
  await page.evaluate(() => {
    navigator.share = async () => {
      throw new DOMException('Canceled', 'AbortError');
    };
  });
  await dialog.getByRole('button', { name: en.shareLink }).click();
  await dialog.getByRole('button', { name: en.back }).click();
  await expect(dialog).toBeHidden();
  await expect(preview).toBeFocused();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(privateCode);
});

test('Finish can invite Start via the clipboard or manual copy', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const link = await createInvite(page, 'finish');
  await expect(page.getByText(en.inviteStart)).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
  });
  await page.getByRole('button', { name: en.shareLink }).click();
  await expect(page.getByText(en.copied)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await page.getByRole('button', { name: en.revealCode }).click();
  await page.getByRole('button', { name: en.copyCode }).click();
  await expect(page.getByText(en.copyManually)).toBeVisible();
  await page.getByRole('button', { name: 'Hrvatski' }).click();
  await expect(page.getByText(hr.inviteStart)).toBeVisible();
  await expect(page.getByText(hr.manualJoin)).toBeVisible();
  await page.getByRole('button', { name: hr.enlargeQr }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(hr.scanStart)).toBeVisible();
  await dialog.getByRole('button', { name: hr.shareLink }).click();
  await expect(dialog.getByLabel(hr.inviteLink)).toHaveValue(link);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'English' }).click();
});
