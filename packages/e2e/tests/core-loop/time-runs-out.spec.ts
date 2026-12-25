// spec: handbook/qa/test-cases.md TC-08
import { t } from '../../support/i18n.ts';
import { cell, expectScore, next, seat, seatTable } from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

/** The table's 25 seconds to buzz in, and a little more. */
const PAST_THE_BUZZ_TIME = 27_000;

test.describe('the core game loop', () => {
  test("nobody presses before the table's time runs out", async ({ browser }) => {
    test.setTimeout(120_000);
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const everyPage = [desktopHost.page, desktopPlayer.page, phonePlayer.page, desktopWatcher.page];
    const desktopPages = [desktopHost.page, desktopPlayer.page, desktopWatcher.page];
    const question = desktopWatcher.page.getByText('What is 2 + 2?', { exact: false });
    const nextButton = desktopHost.page.getByRole('button', {
      name: t('board.next'),
      exact: true,
    });

    // 1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(question).toBeVisible();
    await next(desktopHost);
    for (const page of [desktopPlayer.page, phonePlayer.page]) {
      await expect(
        page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
      ).toBeEnabled();
    }

    // 2. Nobody presses. Wait 27 seconds.
    await desktopHost.page.waitForTimeout(PAST_THE_BUZZ_TIME);
    await expect(question).toBeVisible();
    await expect(nextButton).toBeVisible();
    for (const page of desktopPages) {
      await expectScore(page, 'DesktopPlayer', 0);
      await expectScore(page, 'PhonePlayer', 0);
    }

    // 3. DesktopHost clicks "Next": the time is up, so one click shows the answer.
    await nextButton.click();
    for (const page of everyPage) {
      await expect(page.getByText(t('board.reveal'), { exact: true })).toBeVisible();
      await expect(page.getByText('4', { exact: true })).toBeVisible();
    }
    for (const page of desktopPages) {
      await expectScore(page, 'DesktopPlayer', 0);
      await expectScore(page, 'PhonePlayer', 0);
    }

    // 4. DesktopHost opens "Chat and events".
    await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
    const feed = desktopHost.page.getByRole('complementary');
    await expect(
      feed.getByText(t('feed.unscored.timeUp', { theme: 'Content', price: 100 })),
    ).toBeVisible();
    await expect(feed.getByRole('button', { name: t('feed.award.open') })).toBeVisible();

    // 5. DesktopHost clicks "Next".
    await next(desktopHost);
    for (const page of desktopPages) {
      await expect(page.getByTitle('Content', { exact: true })).toBeVisible();
      await expect(cell(page, 'Content', 100)).toHaveCount(0);
      await expect(
        seat(page, 'DesktopPlayer').getByRole('button', { name: t('seat.turns.pick') }),
      ).toBeVisible();
    }
  });
});
