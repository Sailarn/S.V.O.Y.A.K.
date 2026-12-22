// The host's «Edit the board» tool. Regression test for bug #1: taking the last cells off
// left the round stuck, since the round's end was only checked when a question closed.
import { t } from '../support/i18n.ts';
import { cell, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** Every cell of round 1 in the test pack. */
const ROUND_ONE = [
  ...[100, 200, 300, 400, 500, 600].map((price) => ['Content', price] as const),
  ...[100, 200, 300, 400, 500, 600].map((price) => ['Answers', price] as const),
  ['Numbers', 100] as const,
];

test('emptying the board with "Edit the board" ends the round (bug #1)', async ({ browser }) => {
  const { desktopHost, desktopPlayer } = await seatTable(browser);

  await desktopHost.page.getByRole('button', { name: t('tools.short') }).click();
  await desktopHost.page.getByRole('button', { name: t('tools.items.board.title') }).click();
  for (const [theme, price] of ROUND_ONE) await cell(desktopHost.page, theme, price).click();

  // The last cell taken off ends the round at once, closing the editor with it.
  const roundEnd = t('roundEnd.title', { number: 1 });
  await expect(desktopHost.page.getByText(roundEnd)).toBeVisible();
  await expect(desktopPlayer.page.getByText(roundEnd)).toBeVisible();
});
