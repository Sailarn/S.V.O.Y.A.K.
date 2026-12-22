import { t } from '../support/i18n.ts';
import { cell, expectScore, openBuzzers, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** A patch carries the few places that changed: a few hundred bytes, never the whole room
 *  (~50–100 KB). Generous, so a busy step still passes. */
const PATCH_MAX_BYTES = 5_000;

/** What the screen was sent, by message kind: `joined` carries the whole room, `room` is the
 *  whole room again, `room_patch` a change. */
function kindOf(payload: string): string {
  return (JSON.parse(payload) as { t: string }).t;
}

test('a screen is sent the room as it joins, then only patches while a question plays', async ({
  browser,
}) => {
  const table = await seatTable(browser);
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
  const received: string[] = [];
  desktopWatcher.page.on('websocket', (socket) =>
    socket.on('framereceived', (frame) => received.push(frame.payload.toString())),
  );
  await desktopWatcher.page.reload();
  await expect(cell(desktopWatcher.page, 'Content', 100)).toBeVisible();

  await cell(desktopPlayer.page, 'Content', 100).click();
  await openBuzzers(desktopHost, 'What is 2 + 2?');
  await phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }).click();
  await desktopHost.page
    .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
    .click();
  await expectScore(desktopWatcher.page, 'PhonePlayer', 100);

  const kinds = received.map(kindOf);
  const patches = received.filter((payload) => kindOf(payload) === 'room_patch');
  expect(kinds.filter((kind) => kind === 'joined')).toHaveLength(1);
  expect(kinds.filter((kind) => kind === 'room')).toHaveLength(0);
  expect(patches.length).toBeGreaterThanOrEqual(4);
  expect(Math.max(...patches.map((payload) => payload.length))).toBeLessThan(PATCH_MAX_BYTES);
});
