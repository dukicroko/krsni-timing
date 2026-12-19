import { expect, test } from '@playwright/test';
import { en } from '../src/i18n/en';

test('a guest stays in the directory and moving a CSV rider preserves race numbers', async ({
  page,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const guest = 'Ana Kovač ' + suffix;
  const races: { race: { id: string }; ownerToken: string }[] = [];
  const dialog = page.getByRole('dialog');
  const rows = page.getByRole('region', { name: 'Start list' }).getByRole('listitem');
  const click = (name: string) => dialog.getByRole('button', { name, exact: true }).click();

  async function createSession() {
    await page.goto('/new/1/training');
    await page.getByLabel(en.name).fill('Roster ' + suffix + ' ' + races.length);
    const created = page.waitForResponse('**/api/races');
    await page.getByRole('button', { name: en.create }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    races.push(await response.json());
    await page.getByRole('link', { name: 'Riders', exact: true }).click();
    await page.getByRole('button', { name: 'Add riders', exact: true }).click();
  }

  async function save(change: () => Promise<void>) {
    const saved = page.waitForResponse('**/actions');
    await change();
    expect((await saved).ok()).toBe(true);
  }

  try {
    await createSession();
    await click('Add new rider');
    await dialog.getByLabel('Rider name').fill(guest);
    await click('Add rider');
    await expect(dialog.getByRole('alert')).toHaveText('Choose a category');
    await click('Junior');
    await save(() => click('Add rider'));

    await click('Paste list or upload CSV');
    await dialog
      .getByRole('textbox')
      .fill('Name,Club,Category\nLuka ' + suffix + ',BK Split,Senior');
    await click('Review list');
    await save(() => click('Add riders · 1'));
    await click('Done · 2');
    await save(() => page.getByRole('button', { name: 'Move ' + guest }).press('ArrowDown'));
    await expect(rows.first()).toContainText('#2');
    await expect(rows.last()).toContainText(guest);

    await createSession();
    await dialog.getByRole('searchbox').fill('kovac ' + suffix);
    await save(() => click('Add rider ' + guest));
    await click('Done · 1');
    await expect(rows.first()).toContainText('Junior');
    await expect(rows.first()).toContainText('#1');
  } finally {
    for (const { race, ownerToken } of races) {
      const removed = await page.request.delete('/api/races/' + race.id, {
        headers: { Authorization: 'Bearer ' + ownerToken },
      });
      expect(removed.status()).toBe(204);
    }
  }
});
