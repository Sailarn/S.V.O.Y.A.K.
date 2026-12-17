// spec: handbook/qa/test-cases.md TC-12

import type { Page } from '@playwright/test';
import { t } from '../../support/i18n.ts';
import { cell, expectScore, next, seat, seatTable, verdictButton } from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

/** Round 1's cells the host takes off the board, leaving only Content 100. */
const TAKEN_OFF = [
  ...[200, 300, 400, 500, 600].map((price) => ['Content', price] as const),
  ...[100, 200, 300, 400, 500, 600].map((price) => ['Answers', price] as const),
  ['Numbers', 100] as const,
];

/** The notes of round 2's themes Cats, Stakes and Delivery, as the test pack has them. */
const ROUND_TWO_THEME_NOTES = [
  'Every kind of cat in the bag.',
  'An auction, for everyone and stakes for everyone.',
  'A line for the host, background music, several right answers, a cat you can keep, and withButton.',
];

/**
 * Starts noting, inside the page, which of `texts` have appeared, and returns a wait for all
 * of them. A card that is up for under a second can pass between two of Playwright's polls on
 * a slow machine; an observer in the page sees every change.
 */
async function noteWhenShown(page: Page, texts: readonly string[]) {
  await page.evaluate((wanted) => {
    const seen = new Set<string>();
    const look = () => {
      for (const text of wanted) if (document.body.textContent?.includes(text)) seen.add(text);
    };
    new MutationObserver(look).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    look();
    Object.assign(window, { shownTexts: seen });
  }, texts);
  return () =>
    page.waitForFunction(
      (count) => (window as unknown as { shownTexts: Set<string> }).shownTexts.size === count,
      texts.length,
    );
}

test.describe('the core game loop', () => {
  test('the last question closes the board and the next round begins', { tag: '@smoke' }, async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const everyPage = [desktopHost.page, desktopPlayer.page, phonePlayer.page, desktopWatcher.page];
    const desktopPages = [desktopHost.page, desktopPlayer.page, desktopWatcher.page];
    const hostPanel = desktopHost.page.getByRole('complementary');

    // 1. DesktopHost clicks "Tools" and then "Edit the board".
    await desktopHost.page.getByRole('button', { name: t('tools.short') }).click();
    await desktopHost.page.getByRole('button', { name: t('tools.items.board.title') }).click();
    await expect(desktopHost.page.getByText(t('tools.board.editing'))).toBeVisible();
    const done = desktopHost.page.getByRole('button', { name: t('tools.board.done') });
    await expect(done).toBeVisible();
    await expect(cell(desktopHost.page, 'Numbers', 100)).toBeVisible();

    // 2. DesktopHost takes off every cell but Content 100, then clicks "Done".
    for (const [theme, price] of TAKEN_OFF) await cell(desktopHost.page, theme, price).click();
    await done.click();
    for (const page of everyPage) {
      await expect(cell(page, 'Content', 100)).toBeVisible();
      await expect(page.getByTitle('Answers', { exact: true })).toBeVisible();
      await expect(page.getByTitle('Numbers', { exact: true })).toBeVisible();
      for (const [theme, price] of TAKEN_OFF) await expect(cell(page, theme, price)).toHaveCount(0);
    }
    for (const page of desktopPages) {
      await expectScore(page, 'DesktopPlayer', 0);
      await expectScore(page, 'PhonePlayer', 0);
    }

    // 3. Content 100 is played, and PhonePlayer answers it right.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    await next(desktopHost);
    await phonePlayer.page.getByRole('button', { name: t('board.buzz.armed') }).click();
    await verdictButton(desktopHost.page, 'accept', 100).click();
    for (const page of desktopPages) await expectScore(page, 'PhonePlayer', 100);

    // 4. DesktopHost clicks "Next".
    await next(desktopHost);
    for (const page of everyPage) {
      await expect(page.getByText(t('roundEnd.title', { number: 1 }))).toBeVisible();
      await expect(page.getByText('Basics', { exact: true })).toBeVisible();
      const standings = page.getByText(t('roundEnd.standings')).locator('xpath=..');
      await expect(standings).toHaveText(/PhonePlayer[\s\S]*100[\s\S]*DesktopPlayer/);
      await expect(page.getByText(t('stats.dynamics'))).toBeVisible();
      await expect(
        page.getByText(t('stats.roundShort', { number: 1 }), { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(t('lobby.readyCount', { ready: 0, players: 2 }), { exact: true }).first(),
      ).toBeVisible();
      await expect(page.getByText(t('roundEnd.waiting'))).toBeVisible();
    }
    // Known bug #4: PhonePlayer, who answered last, keeps the pick mark on the round-end
    // screen, where nobody can pick. This checks today's wrong behaviour; when the fix lands it
    // fails, and the check goes and the issue closes.
    await expect(
      seat(desktopWatcher.page, 'PhonePlayer').getByRole('button', { name: t('seat.picking') }),
    ).toBeVisible();
    // The host's panel counts the same two players as the stage, not the room's four seats:
    // the regression check for a panel that once read "Ready 0 of 4".
    await expect(
      desktopHost.page.getByText(t('lobby.readyCount', { ready: 0, players: 2 }), { exact: true }),
    ).toHaveCount(2);
    const desktopReady = desktopPlayer.page.getByRole('button', { name: t('lobby.imReady') });
    await expect(desktopReady).toBeVisible();
    await phonePlayer.page.getByRole('button', { name: t('lobby.panel') }).click();
    await expect(phonePlayer.page.getByRole('button', { name: t('lobby.imReady') })).toBeVisible();
    await phonePlayer.page.getByRole('button', { name: t('lobby.collapsePanel') }).click();
    const nextRound = desktopHost.page.getByRole('button', { name: t('roundEnd.next') });
    await expect(nextRound).toBeVisible();

    // 5. DesktopPlayer clicks "I'm ready".
    await desktopReady.click();
    await expect(
      desktopPlayer.page.getByRole('button', { name: t('lobby.notReady') }),
    ).toBeVisible();
    for (const page of everyPage) {
      await expect(
        page.getByText(t('lobby.readyCount', { ready: 1, players: 2 }), { exact: true }).first(),
      ).toBeVisible();
    }
    for (const page of desktopPages) {
      await expect(
        seat(page, 'DesktopPlayer').getByRole('button', { name: t('seat.ready') }),
      ).toBeVisible();
    }

    // 6. DesktopHost clicks "Next round" without waiting for PhonePlayer.
    const allThemesShown = await noteWhenShown(desktopWatcher.page, ROUND_TWO_THEME_NOTES);
    await nextRound.click();
    for (const page of everyPage) {
      await expect(page.getByText(t('show.round', { number: 2 }), { exact: true })).toBeVisible();
    }
    await expect(desktopWatcher.page.getByText('Specials', { exact: true })).toBeVisible();
    await expect(
      desktopWatcher.page.getByText('Cats in the bag, stakes and questions for everyone.'),
    ).toBeVisible();
    await expect(
      hostPanel.getByText(new RegExp(`^${t('autoNext.in', { seconds: '\\d+' })}$`)),
    ).toBeVisible();
    await expect(
      hostPanel.getByRole('button', { name: t('board.next'), exact: true }),
    ).toBeVisible();

    // 7. The themes pass by themselves, each with its note.
    await allThemesShown();
    for (const page of everyPage) {
      await expect(page.getByText(t('lobby.round', { current: 2, total: 3 }))).toBeVisible();
      await expect(cell(page, 'Cats', 600)).toBeVisible();
      await expect(cell(page, 'Stakes', 500)).toBeVisible();
      await expect(cell(page, 'Delivery', 500)).toBeVisible();
    }
    for (const page of desktopPages) {
      await expectScore(page, 'PhonePlayer', 100);
      await expectScore(page, 'DesktopPlayer', 0);
      await expect(page.getByRole('button', { name: t('seat.ready') })).toHaveCount(0);
      await expect(
        seat(page, 'DesktopPlayer').getByRole('button', { name: t('seat.picking') }),
      ).toBeVisible();
      await expect(
        seat(page, 'PhonePlayer').getByRole('button', { name: t('seat.picking') }),
      ).toHaveCount(0);
    }
  });
});
