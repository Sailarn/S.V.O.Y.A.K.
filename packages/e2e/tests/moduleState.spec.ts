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
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(
    browser,
    modulePack(CLOSEST_NUMBER),
  );
  await cell(desktopPlayer.page, 'Numbers', 100).click();
  await next(desktopHost);
  await desktopPlayer.page.getByLabel(t('board.write.label'), { exact: true }).fill('2000');
  await desktopPlayer.page.getByRole('button', { name: t('board.write.send') }).click();
  const stage = desktopWatcher.page.frameLocator(`iframe[title="${CLOSEST_NUMBER.ref}"]`);
  await expect(stage.getByText('1 / 2')).toBeVisible();

  await desktopHost.page.reload();
  await desktopPlayer.page.reload();

  const desktopPlayerStage = desktopPlayer.page.frameLocator(
    `iframe[title="${CLOSEST_NUMBER.ref}"]`,
  );
  await expect(desktopPlayerStage.getByText('1 / 2')).toBeVisible();
  await expect(desktopPlayer.page.getByLabel(t('board.write.label'), { exact: true })).toHaveCount(
    0,
  );
  await phonePlayer.page.getByLabel(t('board.write.label'), { exact: true }).fill('1500');
  await phonePlayer.page.getByRole('button', { name: t('board.write.send') }).click();
  await expect(stage.getByText('2061')).toBeVisible();
  await expect(desktopHost.page.getByText(t('module.proposal'))).toBeVisible();
});

test('a game pause stands a module’s own clock still on every screen, and it runs on after', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(
    browser,
    modulePack(CLOCK),
  );
  await cell(desktopPlayer.page, 'Numbers', 100).click();
  await next(desktopHost);
  const stage = desktopWatcher.page.frameLocator(`iframe[title="${CLOCK.ref}"]`);
  await expect.poll(() => ticksOn(stage)).toBeGreaterThan(3);

  await desktopHost.page.getByRole('button', { name: t('hostPause.pause') }).click();
  await expect(desktopWatcher.page.getByText(t('pauseScreen.byHost'))).toBeVisible();
  const atPause = await ticksOn(stage);
  await desktopWatcher.page.waitForTimeout(STILL_MS);
  const afterWaiting = await ticksOn(stage);
  await desktopHost.page.getByRole('button', { name: t('hostPause.resume') }).click();

  expect(afterWaiting).toBe(atPause);
  await expect.poll(() => ticksOn(stage)).toBeGreaterThan(atPause + 3);
});
