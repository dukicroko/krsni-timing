import { expect, test } from '@playwright/test';
import { en } from '../src/i18n/en';

test.use({ timezoneId: 'Europe/Zagreb' });

test('a timekeeper joins, an organizer edits and the creator deletes', async ({
  page,
  browser,
}) => {
  const name = 'Mosor DH ' + crypto.randomUUID().slice(0, 8);
  // It is already July 15 in Zagreb, even though it is still July 14 in UTC.
  await page.clock.setFixedTime(new Date('2026-07-14T22:30:00Z'));
  await page.goto('/new/2/qualification/start');
  await page.getByLabel(en.name).fill(name);
  await page.getByText(en.custom, { exact: true }).click();
  await page.getByLabel(en.seconds).fill('45');
  await page.getByRole('button', { name: en.create }).click();

  await expect(page.getByText(en.saved)).toBeVisible();
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-07-15');
  await expect(page.getByText('Your station: Start')).toBeVisible();
  const joinCode = await page.getByRole('status', { name: en.joinCode }).innerText();
  await page.getByRole('button', { name: en.revealCode }).click();
  const privateCode = await page.getByRole('status', { name: en.organizerCode }).innerText();

  // A separate browser context has none of the creator's local storage.
  const second = await browser.newPage();
  await second.goto('/');
  await second.getByRole('link', { name: en.join }).click();
  await second.getByLabel(en.joinCode).fill(joinCode);
  await expect(second.getByLabel(en.joinCode)).toHaveValue(joinCode.replace(' ', ''));
  await second.getByRole('button', { name: en.joinAction }).click();
  await expect(second.getByText('Your station: Finish')).toBeVisible();
  await second.goto('/');
  await second.goto(page.url());
  await expect(second.getByText('Your station: Finish')).toBeVisible();
  await expect(second.getByText('Start interval · 45 s')).toBeVisible();
  await expect(second.getByRole('button', { name: en.revealCode })).toHaveCount(0);

  // The first phone changes the interval while the second phone has stale data.
  await page.clock.setFixedTime(new Date('2026-07-16T10:00:00Z'));
  await page.getByRole('button', { name: en.edit }).click();
  await expect(page.locator('input[type=date]')).toHaveCount(0);
  await page.getByText('30 s', { exact: true }).click();
  await page.getByRole('button', { name: en.save }).click();
  await expect(page.getByText('Start interval · 30 s')).toBeVisible();
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-07-15');

  await second.getByRole('button', { name: en.edit }).click();
  await second.getByLabel(en.organizerCode).fill(joinCode);
  await expect(second.getByRole('button', { name: en.unlock })).toBeDisabled();
  await second.getByLabel(en.organizerCode).fill('B0000001');
  await second.getByRole('button', { name: en.unlock }).click();
  await expect(second.getByRole('alert')).toHaveText(en.wrongCode);
  await second.getByLabel(en.organizerCode).fill(privateCode);
  await second.getByRole('button', { name: en.unlock }).click();
  await expect(second.getByRole('radio', { name: '30 s' })).toBeChecked();
  const updated = name + ' Final';
  const eventName = second.getByLabel(en.name);
  await eventName.fill(updated);
  await eventName.press('Enter');
  await expect(eventName).not.toBeFocused();
  await expect(eventName).toHaveValue(updated);
  await second.getByRole('button', { name: en.save }).click();
  await expect(second.getByRole('heading', { name: updated })).toBeVisible();
  await expect(second.getByRole('button', { name: en.remove })).toHaveCount(0);
  await second.close();

  await page.goto('/races');
  await page.getByRole('searchbox').fill(name.toLowerCase());
  await page.getByRole('link', { name: new RegExp(updated) }).click();
  await expect(page.getByText('Start interval · 30 s')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: en.remove }).click();
  await expect(page).toHaveURL('/races');
  await expect(page.getByText(updated)).toHaveCount(0);
});
