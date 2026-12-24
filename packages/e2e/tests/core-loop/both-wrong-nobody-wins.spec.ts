// spec: handbook/qa/test-cases.md TC-04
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
  test('both players wrong, nobody wins the question', async ({ browser }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const desktopPages = [desktopHost.page, desktopPlayer.page, desktopWatcher.page];
    const playerPages = [desktopPlayer.page, phonePlayer.page];

    // 1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    await next(desktopHost);
    const phoneBuzz = phonePlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    const desktopBuzz = desktopPlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    await expect(phoneBuzz).toBeEnabled();
    await expect(desktopBuzz).toBeEnabled();

    // 2. PhonePlayer presses "Buzz in!"; DesktopHost clicks "Wrong -100".
    await phoneBuzz.click();
    await verdictButton(desktopHost.page, 'reject', 100).click();
    for (const page of desktopPages) await expectScore(page, 'PhonePlayer', -100);
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();

    // 3. DesktopHost clicks "Next"; DesktopPlayer presses "Buzz in!"; DesktopHost clicks "Wrong -100".
    await next(desktopHost);
    await desktopBuzz.click();
    await verdictButton(desktopHost.page, 'reject', 100).click();
    for (const page of [...playerPages, desktopWatcher.page]) {
      await expect(page.getByText(t('board.reveal'), { exact: true })).toBeVisible();
      await expect(page.getByText('4', { exact: true })).toBeVisible();
      await expect(page.getByText(t('board.buzz.won'))).toHaveCount(0);
    }
    for (const page of playerPages) {
      await expect(page.getByRole('button', { name: t('appeal.mine'), exact: true })).toBeVisible();
    }
    for (const page of desktopPages) {
      await expectScore(page, 'DesktopPlayer', -100);
      await expectScore(page, 'PhonePlayer', -100);
    }
    await expect(
      desktopHost.page.getByRole('button', { name: t('board.next'), exact: true }),
    ).toBeVisible();
    await expect(
      desktopHost.page.getByRole('group', { name: t('board.judge.multiplier') }),
    ).toHaveCount(0);

    // 4. DesktopHost opens "Chat and events".
    await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
    const feed = desktopHost.page.getByRole('complementary');
    await expect(
      feed.getByText(t('feed.verdict', { subject: 'PhonePlayer', change: `${MINUS}100` })),
    ).toBeVisible();
    await expect(
      feed.getByText(t('feed.verdict', { subject: 'DesktopPlayer', change: `${MINUS}100` })),
    ).toBeVisible();
    await expect(
      feed.getByText(t('feed.unscored.wrong', { theme: 'Content', price: 100 })),
    ).toBeVisible();
    // Both have a line of their own to change, so there is nobody left to give it to.
    await expect(feed.getByRole('button', { name: t('feed.info.open') })).toHaveCount(2);
    await expect(feed.getByRole('button', { name: t('feed.award.open') })).toHaveCount(0);

    // 5. DesktopHost clicks "Next".
    await next(desktopHost);
    for (const page of desktopPages) {
      await expect(cell(page, 'Content', 100)).toHaveCount(0);
      await expect(
        seat(page, 'DesktopPlayer').getByRole('button', { name: t('seat.turns.pick') }),
      ).toBeVisible();
    }
  });
});
