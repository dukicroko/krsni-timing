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
  await expect(page.getByRole('button', { name: 'Add riders', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: en.edit })).toHaveCount(0);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-07-15');
  await expect(page.getByText('Your station: Start')).toBeVisible();
  const joinCode = await page.getByRole('status', { name: en.joinCode }).innerText();
  await page.getByRole('button', { name: en.revealCode }).click();
  const privateCode = await page.getByRole('status', { name: en.organizerCode }).innerText();

  // Checking the invite on the creator's own phone should leave their Start tab intact.
  const invite = await page.context().newPage();
  await invite.goto('/join#' + joinCode.replace(/\s/g, ''));
  await invite.getByRole('button', { name: en.joinAction }).click();
  await expect(invite.getByText('Your station: Finish')).toBeVisible();
  await expect(page.getByText('Your station: Start')).toBeVisible();
  await invite.close();
  await page.reload();
  await expect(page.getByText('Your station: Start')).toBeVisible();

  // A separate browser context has none of the creator's local storage.
  const second = await browser.newPage();
  await second.goto('/');
  await second.getByRole('link', { name: en.join }).click();
  await second.getByLabel(en.joinCode).fill(joinCode);
  await expect(second.getByLabel(en.joinCode)).toHaveValue(joinCode.replace(' ', ''));
  await second.getByRole('button', { name: en.joinAction }).click();
  await expect(second.getByText('Your station: Finish')).toBeVisible();
  await expect(second.getByRole('button', { name: en.edit })).toHaveCount(0);
  await second.goto('/');
  await second.goto(page.url());
  await expect(second.getByText('Your station: Finish')).toBeVisible();
  await expect(second.getByText('Start interval · 45 s')).toBeVisible();
  await expect(second.getByRole('button', { name: en.revealCode })).toHaveCount(0);
  await expect(second.getByRole('link', { name: en.join })).toHaveCount(0);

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
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('Start interval · 30 s')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: en.remove }).click();
  await expect(page).toHaveURL('/races');
  await expect(page.getByText(updated)).toHaveCount(0);
});

test('visitors see results and settings until they unlock the event', async ({ page, request }) => {
  const name = 'Public results ' + crypto.randomUUID().slice(0, 8);
  const event = await request.post('/api/races', {
    data: {
      name,
      phones: 1,
      station: 'solo',
      format: 'single',
      intervalSeconds: 30,
      date: '2026-03-01',
    },
  });
  const { race, organizerCode, ownerToken } = await event.json();
  const path = '/races/' + race.id;
  const tab = (name: string) => page.getByRole('link', { name, exact: true });
  const edit = page.getByRole('button', { name: en.edit });
  try {
    await page.goto('/races');
    await page.getByRole('searchbox').fill(name);
    await page.getByRole('link', { name: new RegExp(name) }).click();
    await expect(tab('Results')).toHaveAttribute('aria-current', 'page');
    await expect(edit).toHaveCount(0);
    await expect(tab('Riders')).toHaveCount(0);
    await expect(tab('Timing')).toHaveCount(0);
    for (const restricted of ['riders', 'timing']) {
      await page.goto(path + '?tab=' + restricted);
      await expect(tab('Results')).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { name: 'Provisional results' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Start list' })).toHaveCount(0);
    }
    await page.goto(path);
    await tab('Settings').click();
    await expect(page.getByText(/Enter the organizer code/)).toBeVisible();
    await expect(tab(en.join)).toHaveCount(0);
    await edit.click();
    await page.getByLabel(en.organizerCode).fill(organizerCode);
    await page.getByRole('button', { name: en.unlock }).click();
    await expect(tab('Timing')).toBeVisible();
    await expect(tab('Riders')).toBeVisible();
    await tab('Riders').click();
    await expect(page.getByRole('button', { name: 'Add riders', exact: true })).toBeVisible();
    await tab('Settings').click();
    await edit.click();
    await expect(page.getByLabel(en.name)).toBeVisible();
    await page.goBack();
    await expect(tab('Riders')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByLabel(en.name)).toHaveCount(0);
  } finally {
    const deleted = await request.delete('/api' + path, {
      headers: { Authorization: 'Bearer ' + ownerToken },
    });
    expect(deleted.status()).toBe(204);
  }
});

test('PIN entry returns to this race and stays hidden after joining', async ({ page, request }) => {
  const name = 'Station return ' + crypto.randomUUID().slice(0, 8);
  const event = await request.post('/api/races', {
    data: {
      name,
      phones: 2,
      station: 'start',
      format: 'single',
      intervalSeconds: 60,
      date: '2026-03-01',
    },
  });
  expect(event.status()).toBe(201);
  const { race, joinCode, ownerToken } = await event.json();
  const path = '/races/' + race.id;
  const link = (name: string) => page.getByRole('link', { name, exact: true });
  const pin = page.getByLabel(en.joinCode);

  async function expectJoinedSettings() {
    await expect(link('Settings')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('Your station: Finish')).toBeVisible();
    await expect(link(en.join)).toHaveCount(0);
  }

  try {
    await page.goto(path);
    await expect(link('Results')).toHaveAttribute('aria-current', 'page');
    await link('Settings').click();
    await expect(link(en.join)).toBeVisible();
    const settings = page.url();
    for (const back of ['arrow', 'browser']) {
      await link(en.join).click();
      await expect(pin).toBeVisible();
      if (back === 'arrow') await page.getByText(en.back, { exact: true }).click();
      else await page.goBack();
      await expect(page).toHaveURL(settings);
      await expect(link(en.join)).toBeVisible();
    }

    // Sharing a QR link can open another tab on the same phone.
    const existing = await page.context().newPage();
    await existing.goto(settings);
    await expect(existing.getByRole('link', { name: en.join })).toBeVisible();
    await link(en.join).click();
    await pin.fill(joinCode);
    await page.getByRole('button', { name: en.joinAction }).click();
    await expect(link('Timing')).toHaveAttribute('aria-current', 'page');
    await expect(existing.getByText('Your station: Finish')).toBeVisible();
    await expect(existing.getByRole('link', { name: en.join })).toHaveCount(0);
    await existing.close();
    await link('Settings').click();
    await expectJoinedSettings();
    await page.getByRole('button', { name: en.edit }).click();
    await expect(page.getByLabel(en.organizerCode)).toBeVisible();
    await page.goBack();
    await expect(link('Timing')).toHaveAttribute('aria-current', 'page');

    await link('Settings').click();
    await page.reload();
    await expectJoinedSettings();
    await link(en.races).click();
    await page.getByRole('searchbox').fill(name);
    await page.getByRole('link', { name: new RegExp(name) }).click();
    await link('Settings').click();
    await expectJoinedSettings();
  } finally {
    const deleted = await request.delete('/api' + path, {
      headers: { Authorization: 'Bearer ' + ownerToken },
    });
    expect(deleted.status()).toBe(204);
  }
});
