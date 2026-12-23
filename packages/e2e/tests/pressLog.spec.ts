import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from '../playwright.config.ts';
import { t } from '../support/i18n.ts';
import { cell, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** The room's diagnostics log as lines, or none yet: the server writes it every few seconds. */
function logLines(roomId: string): Record<string, unknown>[] {
  try {
    const text = readFileSync(join(DATA_DIR, 'logs', 'rooms', `${roomId}.jsonl`), 'utf8');
    return text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  } catch {
    return [];
  }
}

test('every press on the buzzer and «Pass» is in the log, with the button’s state and whether the phone’s copy of the game matched', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
  const roomId = new URL(desktopHost.page.url()).pathname.split('/').pop() ?? '';
  await cell(desktopPlayer.page, 'Content', 100).click();
  await next(desktopHost);
  // Before the signal the buzzer's name says so (it reads «Buzz in!» all the same).
  const buzzer = phonePlayer.page.getByRole('button', { name: t('board.buzz.early'), exact: true });
  await expect(buzzer).toBeVisible();

  // Before the signal: a press the phone takes as a false start.
  await buzzer.click();
  await phonePlayer.page.getByRole('button', { name: t('board.buzz.pass'), exact: true }).click();

  await expect
    .poll(
      () =>
        logLines(roomId)
          .filter((line) => line.kind === 'screen' && line.report === 'press')
          .map((line) => ({
            button: line.button,
            state: line.state,
            inStep: line.inStep,
          })),
      { timeout: 20_000 },
    )
    .toEqual(
      expect.arrayContaining([
        { button: 'buzz', state: 'early', inStep: true },
        expect.objectContaining({ button: 'pass', inStep: true }),
      ]),
    );

  // Each line names the phone's player by the id that stays theirs, and their browser.
  const presses = logLines(roomId).filter((line) => line.report === 'press');
  const players = new Set(presses.map((line) => line.player));
  expect(players.size).toBe(1);
  expect([...players][0]).toMatch(/^[0-9a-f]{12}$/);
  expect(presses.every((line) => line.name === 'PhonePlayer' && line.browser)).toBe(true);
});
