import type { FrameLocator } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { CLOSEST_NUMBER, modulePack } from '../support/modulePack.ts';
import { cell, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const CLOCK = { fixture: 'clock-module', ref: 'clock-test@1.0.0', content: {}, settings: {} };
/** Long enough for a running clock of a tick every 100 ms to move on several times. */
const STILL_MS = 1_500;

/** How many ticks the clock module has counted on this stage. */
async function ticksOn(stage: FrameLocator): Promise<number> {
  const text = (await stage.locator('#screen').textContent()) ?? '';
  return Number(/ticks (\d+)/.exec(text)?.[1] ?? Number.NaN);
}

test('a reload mid-module carries on where it was: the host’s brain from its saved state, a player’s stage from its view', async ({
  browser,
}) => {
  const { host, oksana, petro, tv } = await seatTable(browser, modulePack(CLOSEST_NUMBER));
  await cell(oksana.page, 'Числа', 100).click();
  await next(host);
  await oksana.page.getByLabel(t('board.write.label')).fill('2000');
  await oksana.page.getByRole('button', { name: t('board.write.send') }).click();
  const stage = tv.page.frameLocator(`iframe[title="${CLOSEST_NUMBER.ref}"]`);
  await expect(stage.getByText('1 / 2')).toBeVisible();

  await host.page.reload();
  await oksana.page.reload();

  const oksanaStage = oksana.page.frameLocator(`iframe[title="${CLOSEST_NUMBER.ref}"]`);
  await expect(oksanaStage.getByText('1 / 2')).toBeVisible();
  await expect(oksana.page.getByLabel(t('board.write.label'))).toHaveCount(0);
  await petro.page.getByLabel(t('board.write.label')).fill('1500');
  await petro.page.getByRole('button', { name: t('board.write.send') }).click();
  await expect(stage.getByText('2061')).toBeVisible();
  await expect(host.page.getByText(t('module.proposal'))).toBeVisible();
});

test('a game pause stands a module’s own clock still on every screen, and it runs on after', async ({
  browser,
}) => {
  const { host, oksana, tv } = await seatTable(browser, modulePack(CLOCK));
  await cell(oksana.page, 'Числа', 100).click();
  await next(host);
  const stage = tv.page.frameLocator(`iframe[title="${CLOCK.ref}"]`);
  await expect.poll(() => ticksOn(stage)).toBeGreaterThan(3);

  await host.page.getByRole('button', { name: t('hostPause.pause') }).click();
  await expect(tv.page.getByText(t('pauseScreen.byHost'))).toBeVisible();
  const atPause = await ticksOn(stage);
  await tv.page.waitForTimeout(STILL_MS);
  const afterWaiting = await ticksOn(stage);
  await host.page.getByRole('button', { name: t('hostPause.resume') }).click();

  expect(afterWaiting).toBe(atPause);
  await expect.poll(() => ticksOn(stage)).toBeGreaterThan(atPause + 3);
});
