import { expect, test } from '@playwright/test';
import type { Action } from '../src/board/types';
import { en } from '../src/i18n/en';

test('solo finals run unqualified riders first and publish results until reopened', async ({
  page,
  browser,
  request,
}) => {
  await page.goto('/new/1/qualification');
  await page.getByLabel(en.name).fill('Solo qualification ' + crypto.randomUUID().slice(0, 8));
  const created = page.waitForResponse(
    (response) => response.url().endsWith('/api/races') && response.request().method() === 'POST',
  );
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button(en.create).click();
  const { race, organizerCode, ownerToken } = await (await created).json();
  const path = '/api/races/' + race.id;

  async function qualify(action: Action, at: number) {
    const id = crypto.randomUUID();
    const response = await request.post(path + '/actions', {
      headers: { Authorization: 'Bearer ' + organizerCode },
      data: { id, action, at, phase: 'qualification' },
    });
    expect(response.ok()).toBe(true);
    return id;
  }

  try {
    await expect(page.getByText(en.saved)).toBeVisible();
    // Fixed qualifying times keep the expected order independent of browser speed.
    const riders = ['Ivo', 'Lea', 'Maja'].map((name, index) => ({
      id: crypto.randomUUID(),
      bib: index + 1,
      name,
      category: index === 1 ? ('Junior' as const) : ('Senior' as const),
      club: '',
      withdrawn: false,
    }));
    const at = Date.now() - 600_000;
    await qualify({ type: 'add', riders }, at);
    await qualify({ type: 'arm' }, at + 1000);
    const fast = await qualify({ type: 'start', riderId: riders[0].id }, at + 2000);
    await qualify({ type: 'finish', runId: fast }, at + 182_000);
    const slow = await qualify({ type: 'start', riderId: riders[1].id }, at + 190_000);
    await qualify({ type: 'finish', runId: slow }, at + 430_000);
    await qualify({ type: 'dns', riderId: riders[2].id }, at + 440_000);

    await page.goto('/races/' + race.id + '?tab=results');
    page.once('dialog', (dialog) => dialog.accept());
    await button('Prepare finals').click();
    await button('Start countdown').click();
    const order = ['#3 Maja', '#2 Lea', '#1 Ivo'];
    for (const [index, rider] of order.entries()) {
      const next = page.getByText('Up next: ' + (order[index + 1] ?? '—'));
      await expect(next).toBeVisible();
      await expect(page.getByRole('heading', { name: rider })).toBeVisible();
      await button('Start').click();
      await expect(next).toBeVisible();
      await button('Finish ' + rider).click();
    }
    await page.getByRole('link', { name: 'Results', exact: true }).click();
    page.once('dialog', (dialog) => dialog.accept());
    await button('Finalize results').click();
    await expect(button('Reopen event')).toBeEnabled();

    const spectator = await browser.newPage();
    await spectator.goto(page.url());
    await expect(spectator.getByRole('heading', { name: 'Final results' })).toBeVisible();
    await expect(spectator.getByRole('row').filter({ hasText: 'Maja' })).toContainText(
      /\d+:\d\d\.\d\d/,
    );
    await expect(spectator.getByRole('button', { name: 'Reopen event' })).toHaveCount(0);
    await spectator.getByRole('button', { name: 'Qualification', exact: true }).click();
    await expect(spectator.getByRole('row').filter({ hasText: 'Maja' })).toContainText('DNS');
    await spectator.close();

    page.once('dialog', (dialog) => dialog.accept());
    await button('Reopen event').click();
    await expect(button('Finalize results')).toBeEnabled();
    await expect(page.getByRole('heading', { name: 'Provisional results' })).toBeVisible();
  } finally {
    const deleted = await request.delete(path, {
      headers: { Authorization: 'Bearer ' + ownerToken },
    });
    expect(deleted.status()).toBe(204);
  }
});
