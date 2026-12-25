import { t } from '../support/i18n.ts';
import { cell, openBuzzers, seatTable, toAnswer } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const NOTE = 'A note on the question: everyone sees it with the answer.';

test('@phone the pack’s note on an answer waits behind an «i» in the corner', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  await cell(desktopPlayer.page, 'Answers', 300).click();
  await openBuzzers(desktopHost, 'An answer with a picture and notes');
  await toAnswer(desktopHost);

  for (const { page } of [phonePlayer, desktopWatcher]) {
    await expect(page.getByText('Anything', { exact: true })).toBeVisible();
    await expect(page.getByText(NOTE)).toBeHidden();

    await page.getByRole('button', { name: t('board.answerNote') }).click();
    await expect(page.getByRole('dialog').getByText(NOTE)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText(NOTE)).toBeHidden();
  }
});
