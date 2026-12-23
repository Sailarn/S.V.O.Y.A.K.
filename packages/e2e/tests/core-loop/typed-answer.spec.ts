// spec: handbook/qa/test-cases.md TC-11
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

/** The winner's 25 seconds to answer, and a little more. */
const PAST_THE_ANSWER_TIME = 30_000;

test.describe('the core game loop', () => {
  test('@phone the player who buzzed in types the answer and the host sees it', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const desktopPages = [desktopHost.page, desktopPlayer.page, desktopWatcher.page];
    const hostPanel = desktopHost.page.getByRole('complementary');
    const typed = '«5»';

    // 1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice; PhonePlayer buzzes in.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    await next(desktopHost);
    await phonePlayer.page
      .getByRole('button', { name: t('board.buzz.armed'), exact: true })
      .click();
    const answerField = phonePlayer.page.getByRole('textbox', { name: t('board.write.label') });
    const send = phonePlayer.page.getByRole('button', { name: t('board.write.send'), exact: true });
    await expect(answerField).toBeEnabled();
    await expect(answerField).toHaveAttribute('placeholder', t('board.write.placeholder'));
    await expect(send).toBeDisabled();
    await expect(hostPanel.getByText(t('board.judge.aloud'))).toBeVisible();
    await expect(
      desktopPlayer.page.getByRole('button', { name: t('board.buzz.lost') }),
    ).toBeDisabled();
    await expect(
      desktopPlayer.page.getByRole('textbox', { name: t('board.write.label') }),
    ).toHaveCount(0);

    // 2. PhonePlayer types "5" and clicks "Send".
    await answerField.fill('5');
    await send.click();
    await expect(phonePlayer.page.getByText(t('board.write.sent', { answer: '5' }))).toBeVisible();
    await expect(hostPanel.getByText(typed, { exact: true })).toBeVisible();
    await expect(hostPanel.getByText(t('board.judge.aloud'))).toHaveCount(0);
    await expect(
      seat(desktopHost.page, 'PhonePlayer').getByText(typed, { exact: true }),
    ).toBeVisible();
    for (const page of [desktopPlayer.page, desktopWatcher.page]) {
      const phoneSeat = seat(page, 'PhonePlayer');
      await expect(phoneSeat.getByText(t('board.write.answered'), { exact: true })).toBeVisible();
      await expect(phoneSeat.getByText(typed)).toHaveCount(0);
    }

    // 3. Wait until the 25-second answer clock runs out.
    await expect(answerField).toHaveAttribute('placeholder', t('board.write.closed'), {
      timeout: PAST_THE_ANSWER_TIME,
    });
    await expect(answerField).toBeDisabled();
    await expect(send).toBeDisabled();
    await expect(
      desktopHost.page.getByRole('group', { name: t('board.judge.multiplier') }),
    ).toBeVisible();

    // 4. DesktopHost clicks "Wrong -100".
    await verdictButton(desktopHost.page, 'reject', 100).click();
    for (const page of desktopPages) {
      await expectScore(page, 'PhonePlayer', -100);
      await expect(
        seat(page, 'PhonePlayer').getByText(`${MINUS}100`, { exact: true }).last(),
      ).toBeVisible();
      await expect(seat(page, 'PhonePlayer').getByText(typed, { exact: true })).toBeVisible();
    }
    await phonePlayer.page.getByRole('button', { name: t('lobby.panel') }).click();
    await expectScore(phonePlayer.page, 'PhonePlayer', -100);
    await expect(
      seat(phonePlayer.page, 'PhonePlayer').getByText(typed, { exact: true }),
    ).toBeVisible();
  });
});
