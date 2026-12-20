import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import type { Board } from '../src/board/types';
import { en } from '../src/i18n/en';

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

async function addRiders(
  request: APIRequestContext,
  path: string,
  organizerCode: string,
  phase: Board['phase'],
  list: [number, string][],
) {
  const riders = list.map(([bib, name]) => ({
    id: crypto.randomUUID(),
    bib,
    name,
    category: 'Senior',
    club: '',
    withdrawn: false,
  }));
  const added = await request.post(path + '/actions', {
    headers: { Authorization: 'Bearer ' + organizerCode },
    data: {
      id: crypto.randomUUID(),
      at: Date.now(),
      phase,
      action: { type: 'add', riders },
    },
  });
  expect(added.ok()).toBe(true);
}

test('a Start volunteer sees the same countdown when the organizer is at Finish', async ({
  page,
  request,
}) => {
  const created = await request.post('/api/races', {
    data: {
      name: 'Training ' + crypto.randomUUID().slice(0, 8),
      phones: 2,
      station: 'finish',
      format: 'training',
      intervalSeconds: 30,
      date: '2026-03-01',
    },
  });
  const { race, ownerToken, organizerCode, joinCode } = await created.json();
  const path = '/api/races/' + race.id;
  try {
    await addRiders(request, path, organizerCode, 'training', [
      [8, 'Luka'],
      [41, 'Lea'],
      [12, 'Ivo'],
    ]);
    await page.goto('/join#' + joinCode);
    await button(page, en.joinAction).click();
    await expect(page.getByText('Your station: Start')).toBeVisible();
    const countdown = button(page, 'Start countdown');
    await expect(countdown).toHaveClass(/timing-arm/);
    await expect(page.getByText('Up next: #41 Lea')).toBeVisible();
    await countdown.click();
    await expect(page.getByText('Up next: #41 Lea')).toBeVisible();
    await button(page, 'Start').click();
    await expect(page.getByText('Up next: #12 Ivo')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Lea/ })).toBeVisible();
  } finally {
    const deleted = await request.delete(path, {
      headers: { Authorization: 'Bearer ' + ownerToken },
    });
    expect(deleted.status()).toBe(204);
  }
});

test('two stations keep offline starts and correct an overtake without losing either start', async ({
  page: start,
  browser,
  request,
}) => {
  test.setTimeout(60_000);
  await start.goto('/new/2/single/start');
  await start.getByLabel(en.name).fill('Downhill timing ' + crypto.randomUUID().slice(0, 8));
  const created = start.waitForResponse(
    (response) => response.url().endsWith('/api/races') && response.request().method() === 'POST',
  );
  await button(start, en.create).click();
  const { race, ownerToken, organizerCode } = await (await created).json();
  const path = '/api/races/' + race.id;
  const finish = await browser.newPage();

  async function board(): Promise<Board> {
    const response = await request.get(path + '/board');
    return (await response.json()).board;
  }

  try {
    await start.getByRole('link', { name: 'Settings', exact: true }).click();
    const pin = await start.getByRole('status', { name: en.joinCode }).innerText();
    await addRiders(request, path, organizerCode, 'single', [
      [1, 'Ana'],
      [2, 'Ivan'],
    ]);
    await start.getByRole('link', { name: 'Timing', exact: true }).click();
    const countdown = button(start, 'Start countdown');
    await expect(countdown).toHaveClass(/timing-arm/);
    await expect(start.getByText('Up next: #2 Ivan')).toBeVisible();
    await countdown.click();
    await expect.poll(async () => (await board()).armedAt).not.toBeNull();
    expect((await board()).runs).toHaveLength(0);
    await expect(button(start, 'Stop timing')).toHaveCount(0);
    await expect(start.getByText('Up next: #2 Ivan')).toBeVisible();
    await button(start, 'Change rider').click();
    await button(start, '#2 Ivan').click();
    await expect(start.getByText('Up next: #1 Ana')).toBeVisible();
    await button(start, 'Change rider').click();
    await button(start, '#1 Ana').click();

    await finish.goto(new URL('/join#' + pin.replace(/\s/g, ''), start.url()).href);
    await button(finish, en.joinAction).click();
    const capture = button(finish, 'Finish now');
    await expect(capture).toBeVisible();
    await finish.getByRole('link', { name: 'Settings', exact: true }).click();
    await expect(finish.getByRole('link', { name: en.join })).toHaveCount(0);
    await button(finish, en.edit).click();
    await expect(finish.getByLabel(en.organizerCode)).toBeVisible();
    await button(finish, en.back).click();
    await expect(capture).toBeVisible();

    // Start can continue manually before the next beep, even with no connection.
    await start.context().setOffline(true);
    await button(start, 'Start').click();
    await button(start, 'Start').click();
    let confirmation = '';
    start.once('dialog', async (dialog) => {
      confirmation = dialog.message();
      await dialog.dismiss();
    });
    await button(start, 'Undo start').click();
    expect(confirmation).toContain('Are you sure you want to undo?');

    // Finish has no starts yet. A quick double tap must record two separate crossings.
    await capture.dblclick();
    await expect.poll(async () => (await board()).unassigned.length).toBe(2);
    const offline = await board();
    expect(offline.runs).toHaveLength(0);
    await start.context().setOffline(false);
    await expect(button(finish, 'Finish #2 Ivan')).toBeVisible({ timeout: 12_000 });
    const starts = (await board()).runs.map((run) => run.start);
    expect(starts).toHaveLength(2);

    // Ivan passed Ana. Correct the first finish after accidentally choosing Ana.
    const assign = finish.getByRole('button', { name: /Assign rider/ });
    await assign.first().click();
    await button(finish, '#1 Ana').click();
    await button(finish, 'More options · #1 Ana').click();
    await button(finish, 'Reassign finish').click();
    await button(finish, '#2 Ivan').click();
    await assign.click();
    await button(finish, '#1 Ana').click();
    const [first, second] = offline.unassigned;
    await expect
      .poll(async () => (await board()).runs.map((run) => ({ id: run.finishId, at: run.finish })))
      .toEqual([second, first]);

    // Undoing a finish puts only that rider back on track, ready for a direct tap.
    await button(finish, 'More options · #1 Ana').click();
    await button(finish, 'Undo finish').click();
    await expect
      .poll(async () => (await board()).runs.map((run) => run.finish))
      .toEqual([null, first.at]);
    // With only Ana still racing, Finish now can match the crossing immediately.
    await capture.click();
    await expect.poll(async () => (await board()).runs[0].status).toBe('finished');
    const result = await board();
    expect(result.runs.map((run) => run.start)).toEqual(starts);
    expect(result.unassigned).toHaveLength(0);
    await expect(button(finish, 'Stop timing')).toHaveCount(0);
    await expect(button(start, 'Stop timing')).toHaveCount(0);
    await start.getByRole('link', { name: 'Results', exact: true }).click();
    await expect(button(start, 'Finalize results')).toBeEnabled({ timeout: 10_000 });
  } finally {
    await finish.close();
    const deleted = await request.delete(path, {
      headers: { Authorization: 'Bearer ' + ownerToken },
    });
    expect(deleted.status()).toBe(204);
  }
});
