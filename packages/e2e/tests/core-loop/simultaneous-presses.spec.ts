// spec: handbook/qa/test-cases.md TC-07
import type { Page } from '@playwright/test';
import { t } from '../../support/i18n.ts';
import {
  cell,
  expectScore,
  MINUS,
  next,
  seat,
  seatTable,
  verdictButton,
} from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

test.describe('the core game loop', () => {
  test('two presses at almost the same moment give exactly one winner', async ({ browser }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const desktopPages = [desktopHost.page, desktopPlayer.page, desktopWatcher.page];
    const hostPanel = desktopHost.page.getByRole('complementary');
    const pressTime = new RegExp(`^${t('seat.pressSeconds', { seconds: '\\d+\\.\\d+' })}$`);
    const buzzerOf = (page: Page, key: string) =>
      page.getByRole('button', { name: t(key), exact: true });

    // 1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    await next(desktopHost);
    const desktopBuzz = buzzerOf(desktopPlayer.page, 'board.buzz.armed');
    const phoneBuzz = buzzerOf(phonePlayer.page, 'board.buzz.armed');
    await expect(desktopBuzz).toBeEnabled();
    await expect(phoneBuzz).toBeEnabled();

    // 2. Both players press "Buzz in!" together.
    await Promise.all([desktopBuzz.click(), phoneBuzz.click()]);
    await expect(
      desktopHost.page.getByRole('group', { name: t('board.judge.multiplier') }),
    ).toBeVisible();
    // The winner's button reads "Answering…" once the server has settled the race.
    const phoneAnswering = buzzerOf(phonePlayer.page, 'board.buzz.thinking');
    const desktopAnswering = buzzerOf(desktopPlayer.page, 'board.buzz.thinking');
    await expect
      .poll(async () => (await phoneAnswering.count()) + (await desktopAnswering.count()))
      .toBe(1);
    const phoneWon = (await phoneAnswering.count()) === 1;
    const [winner, loser] = phoneWon ? [phonePlayer, desktopPlayer] : [desktopPlayer, phonePlayer];
    await expect(buzzerOf(winner.page, 'board.buzz.thinking')).toBeVisible();
    await expect(buzzerOf(loser.page, 'board.buzz.lost')).toBeDisabled();
    await expect(hostPanel.getByText(winner.name, { exact: true })).toBeVisible();
    await expect(hostPanel.getByText(loser.name, { exact: true })).toHaveCount(0);
    for (const page of desktopPages) {
      await expect(seat(page, 'DesktopPlayer').getByText(pressTime)).toBeVisible();
      await expect(seat(page, 'PhonePlayer').getByText(pressTime)).toBeVisible();
    }

    // 3. DesktopHost clicks "Wrong -100", then "Next".
    await verdictButton(desktopHost.page, 'reject', 100).click();
    await expect(buzzerOf(winner.page, 'board.buzz.wrong')).toBeVisible();
    for (const page of desktopPages) {
      await expectScore(page, winner.name, -100);
      await expect(
        seat(page, winner.name).getByText(`${MINUS}100`, { exact: true }).last(),
      ).toBeVisible();
    }
    await next(desktopHost);
    const loserBuzz = buzzerOf(loser.page, 'board.buzz.armed');
    await expect(loserBuzz).toBeEnabled();

    // 4. The other player presses "Buzz in!"; DesktopHost clicks "Right +100".
    await loserBuzz.click();
    await expect(hostPanel.getByText(loser.name, { exact: true })).toBeVisible();
    await verdictButton(desktopHost.page, 'accept', 100).click();
    await expect(loser.page.getByText(t('board.buzz.won'))).toBeVisible();
    for (const page of desktopPages) {
      await expectScore(page, loser.name, 100);
      await expectScore(page, winner.name, -100);
    }
  });
});
