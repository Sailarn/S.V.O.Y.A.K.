// spec: handbook/qa/test-cases.md TC-16
// A whole game of the short pack, from the first pick to the results: two rounds of plain
// questions, the standings between them, the next round's start, the final's striking,
// stakes, written answers and verdicts, and the end of the game, on every screen.
import type { Page } from '@playwright/test';
import { SHORT_PACK } from '../support/globalSetup.ts';
import { t } from '../support/i18n.ts';
import {
  cell,
  expectScore,
  next,
  openBuzzers,
  type Person,
  seatTable,
  verdictButton,
} from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** The picker opens a cell, the host opens the buzzers, `answerer` buzzes and the host
 *  accepts the answer. */
async function playRight(
  table: { desktopHost: Person; picker: Person; answerer: Person },
  question: { theme: string; price: number; text: string },
): Promise<void> {
  await cell(table.picker.page, question.theme, question.price).click();
  await openBuzzers(table.desktopHost, question.text);
  await table.answerer.page
    .getByRole('button', { name: t('board.buzz.armed'), exact: true })
    .click();
  await verdictButton(table.desktopHost.page, 'accept', question.price).click();
}

/** The standings card of a finished round, or of the game, read as text in order. */
function standingsOf(page: Page, heading: string) {
  return page.getByText(heading, { exact: true }).locator('xpath=..');
}

test('a whole game is played through to the final and its results', { tag: '@smoke' }, async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const table = await seatTable(browser, SHORT_PACK);
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
  const everyPage = [desktopHost.page, desktopPlayer.page, phonePlayer.page, desktopWatcher.page];
  const desktopPages = [desktopHost.page, desktopPlayer.page, desktopWatcher.page];

  // Round 1: DesktopPlayer takes 100, PhonePlayer 200.
  await playRight(
    { desktopHost, picker: desktopPlayer, answerer: desktopPlayer },
    { theme: 'Sums', price: 100, text: 'What is 1 + 1?' },
  );
  for (const page of desktopPages) await expectScore(page, 'DesktopPlayer', 100);
  await next(desktopHost);
  await playRight(
    { desktopHost, picker: desktopPlayer, answerer: phonePlayer },
    { theme: 'Sums', price: 200, text: 'What is 2 + 3?' },
  );
  for (const page of desktopPages) await expectScore(page, 'PhonePlayer', 200);

  // Round 1's results, then round 2's start, with the lower score to pick.
  await next(desktopHost);
  for (const page of everyPage) {
    await expect(page.getByText(t('roundEnd.title', { number: 1 }))).toBeVisible();
    await expect(page.getByText('Opening', { exact: true })).toBeVisible();
    await expect(standingsOf(page, t('roundEnd.standings'))).toHaveText(
      /PhonePlayer[\s\S]*200[\s\S]*DesktopPlayer[\s\S]*100/,
    );
  }
  await desktopHost.page.getByRole('button', { name: t('roundEnd.next') }).click();
  for (const page of everyPage) {
    await expect(page.getByText(t('show.round', { number: 2 }), { exact: true })).toBeVisible();
  }
  await expect(desktopWatcher.page.getByText('Closing', { exact: true })).toBeVisible();
  for (const page of everyPage) {
    await expect(page.getByText(t('lobby.round', { current: 2, total: 3 }))).toBeVisible();
    await expect(cell(page, 'Colours', 300)).toBeVisible();
  }

  // Round 2: DesktopPlayer, lowest, picks and takes 300.
  await playRight(
    { desktopHost, picker: desktopPlayer, answerer: desktopPlayer },
    { theme: 'Colours', price: 300, text: 'What colour is the sky on a clear day?' },
  );
  for (const page of desktopPages) await expectScore(page, 'DesktopPlayer', 400);
  await next(desktopHost);
  for (const page of everyPage) {
    await expect(page.getByText(t('roundEnd.title', { number: 2 }))).toBeVisible();
    await expect(standingsOf(page, t('roundEnd.standings'))).toHaveText(
      /DesktopPlayer[\s\S]*400[\s\S]*PhonePlayer[\s\S]*200/,
    );
  }

  // The final: striking down to one theme.
  await desktopHost.page.getByRole('button', { name: t('roundEnd.next') }).click();
  for (const page of everyPage) {
    await expect(page.getByText(t('board.final.title'), { exact: true })).toBeVisible({
      timeout: 30_000,
    });
  }

  // The final: the higher score strikes the last theme but one, here the only strike.
  await expect(desktopPlayer.page.getByText(t('board.turn.yours.strike'))).toBeVisible();
  for (const page of [desktopHost.page, phonePlayer.page, desktopWatcher.page]) {
    await expect(
      page.getByText(`DesktopPlayer ${t('board.turn.theirs.strike')}`, { exact: false }),
    ).toBeVisible();
  }
  await desktopPlayer.page.getByRole('button', { name: 'Rivers', exact: true }).click();
  for (const page of everyPage) {
    await expect(page.getByText(t('board.stakeAll.title'), { exact: true })).toBeVisible();
  }

  // Everyone stakes all in, then writes an answer.
  for (const [player, score] of [
    [desktopPlayer, 400],
    [phonePlayer, 200],
  ] as const) {
    await player.page
      .getByRole('button', { name: t('board.stakeAll.allIn', { amount: score }) })
      .click();
  }
  await expect(desktopHost.page.getByText('The largest planet', { exact: false })).toBeVisible();
  await next(desktopHost);
  for (const [player, answer] of [
    [desktopPlayer, 'Jupiter'],
    [phonePlayer, 'Mars'],
  ] as const) {
    await player.page.getByRole('textbox', { name: t('board.write.label') }).fill(answer);
    await player.page.getByRole('button', { name: t('board.write.send'), exact: true }).click();
  }
  // The host judges each written answer for its stake, and the game ends.
  await verdictButton(desktopHost.page, 'accept', 400).click();
  await verdictButton(desktopHost.page, 'reject', 200).click();
  for (const page of everyPage) {
    await expect(page.getByText('Jupiter', { exact: true }).first()).toBeVisible();
  }
  await next(desktopHost);
  for (const page of everyPage) {
    await expect(page.getByText(t('end.title'), { exact: true }).first()).toBeVisible();
    // Three questions and the final's one theme played; the theme struck off does not count.
    await expect(page.getByText(t('end.questionsPlayed', { count: 4 }))).toBeVisible();
    await expect(standingsOf(page, t('end.standings'))).toHaveText(
      /DesktopPlayer[\s\S]*800[\s\S]*PhonePlayer[\s\S]*0/,
    );
  }

  // Every question played, the final's too, can still be opened from the chat.
  const watcher = desktopWatcher.page;
  await watcher.getByRole('button', { name: t('chat.title') }).click();
  const open = watcher.getByRole('button', { name: t('finished.open'), exact: true });
  await expect(open).toHaveCount(4);
  await open.last().click();
  await expect(
    watcher.getByRole('dialog').getByText('The largest planet', { exact: false }),
  ).toBeVisible();
});
