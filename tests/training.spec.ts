import { expect, test, type Page } from '@playwright/test';
import { en } from '../src/i18n/en';

function tab(page: Page, name: string) {
  return page.getByRole('link', { name, exact: true });
}

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

test('solo training resets after a lap, stops from Timing and can be reopened', async ({
  page,
  request,
}) => {
  await page.goto('/new/1/training');
  await page.getByLabel(en.name).fill('Solo laps ' + crypto.randomUUID().slice(0, 8));
  await page.getByText('30 s', { exact: true }).click();
  const created = page.waitForResponse('**/api/races');
  await button(page, en.create).click();
  const { race, ownerToken } = await (await created).json();
  try {
    await expect(button(page, 'Add riders')).toBeVisible();
    await tab(page, 'Timing').click();
    await expect(page.getByText('Waiting for riders')).toBeVisible();
    await expect(page.getByText('Add them on the Riders page')).toBeVisible();
    await tab(page, 'Riders').click();
    await button(page, 'Add riders').click();
    await button(page, 'Add new rider').click();
    const name = 'Luka ' + crypto.randomUUID().slice(0, 8);
    await page.getByLabel('Rider name').fill(name);
    await button(page, 'Senior').click();
    await button(page, 'Add rider').click();
    await button(page, 'Done · 1').click();
    await tab(page, 'Timing').click();
    await expect(button(page, 'Start')).toHaveCount(0);
    await expect(page.getByText('Tap Start when the rider leaves.')).toBeVisible();
    await button(page, 'Start countdown').click();
    const clock = page.locator('.timing-clock');
    await expect(clock).toHaveText('00:30');
    const start = button(page, 'Start');
    const heading = page.getByRole('heading', { name: /Run 1/ });
    const nameSize = await heading.evaluate((node) => getComputedStyle(node).fontSize);
    const size = await start.boundingBox();
    await start.click();
    const finish = button(page, 'Finish #1 ' + name);
    await expect(finish).toBeVisible();
    await expect(page.getByText('Up next: —')).toBeVisible();
    await expect(heading).toHaveCSS('font-size', nameSize);
    expect(await finish.boundingBox()).toMatchObject({ width: size!.width, height: size!.height });
    const stop = button(page, 'Stop timing');
    await expect(stop).toBeDisabled();
    // Ensure an interval measured from the start would visibly differ.
    await expect(page.locator('.solo-elapsed')).toHaveText(/^00:0[2-9]\./);
    await finish.click();
    await expect(clock).toHaveText('00:30');
    await expect(page.getByRole('heading', { name: /Run 2/ })).toBeVisible();
    await expect(stop).toBeEnabled();
    page.once('dialog', (dialog) => dialog.dismiss());
    await stop.click();
    await expect(button(page, 'Start')).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await stop.click();
    await expect(page.getByRole('heading', { name: 'Final results' })).toBeVisible();
    await expect(tab(page, 'Results')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('rowgroup').filter({ hasText: name })).toContainText('Run 1');
    await expect(button(page, en.edit)).toHaveCount(0);
    await expect(button(page, 'Reopen event')).toBeEnabled();
    await tab(page, 'Timing').click();
    await expect(button(page, 'Start')).toHaveCount(0);
    await tab(page, 'Results').click();
    page.once('dialog', (dialog) => dialog.accept());
    await button(page, 'Reopen event').click();
    await tab(page, 'Timing').click();
    await expect(button(page, 'Start')).toBeEnabled();
  } finally {
    const deleted = await request.delete('/api/races/' + race.id, {
      headers: { Authorization: 'Bearer ' + ownerToken },
    });
    expect(deleted.status()).toBe(204);
  }
});
