// Open bugs, pinned as expected failures. Each test checks what should happen, so it fails
// while the bug is there and Playwright counts that as a pass. The day a fix lands the test
// passes, Playwright reports it as failing, and that is the signal to drop `test.fail()` and
// close the issue. Every check here fails on an assertion with a short timeout, never on the
// test's own timeout, which `test.fail()` does not excuse.
import { t } from '../support/i18n.ts';
import { cell, next, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** Every cell of round 1 in the test pack. */
const ROUND_ONE = [
  ...[100, 200, 300, 400, 500, 600].map((price) => ['Content', price] as const),
  ...[100, 200, 300, 400, 500, 600].map((price) => ['Answers', price] as const),
  ['Numbers', 100] as const,
];

/** Long enough for the server's answer to reach the screen, short of the test's own timeout. */
const SHORT = { timeout: 5_000 };

test.describe('known bugs', () => {
  test('emptying the board with "Edit the board" ends the round (bug: issue not filed yet)', async ({
    browser,
  }) => {
    test.fail(
      true,
      'The round end is only checked when a question closes, not after a board edit.',
    );
    const { desktopHost } = await seatTable(browser);

    await desktopHost.page.getByRole('button', { name: t('tools.short') }).click();
    await desktopHost.page.getByRole('button', { name: t('tools.items.board.title') }).click();
    for (const [theme, price] of ROUND_ONE) await cell(desktopHost.page, theme, price).click();
    await desktopHost.page.getByRole('button', { name: t('tools.board.done') }).click();

    for (const [theme, price] of ROUND_ONE) {
      await expect(cell(desktopHost.page, theme, price)).toHaveCount(0);
    }
    await expect(desktopHost.page.getByText(t('roundEnd.title', { number: 1 }))).toBeVisible(SHORT);
  });

  test('the buzzer keeps its visible label "Buzz in!" in its name before the signal (bug: issue not filed yet)', async ({
    browser,
  }) => {
    test.fail(
      true,
      'Before the signal the accessible name replaces the visible label (WCAG 2.5.3).',
    );
    const { desktopHost, desktopPlayer } = await seatTable(browser);

    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);

    await expect(desktopPlayer.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    await expect(
      desktopPlayer.page.getByRole('button', { name: t('board.buzz.armed') }),
    ).toBeVisible(SHORT);
  });
});
