import { t } from '../support/i18n.ts';
import { cell, expectScore, openBuzzers, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('a number answer is judged by the game: off by more than the margin is wrong, within it right', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  const buzz = (page: typeof desktopPlayer.page) =>
    page.getByRole('button', { name: t('board.buzz.armed'), exact: true });
  const answer = async (page: typeof desktopPlayer.page, value: string) => {
    await page.getByLabel(t('board.write.label'), { exact: true }).fill(value);
    await page.getByRole('button', { name: t('board.write.send') }).click();
  };
  await cell(desktopPlayer.page, 'Numbers', 100).click();
  await openBuzzers(desktopHost, 'In what year did the First World War begin?');

  await buzz(phonePlayer.page).click();
  await answer(phonePlayer.page, '1920');
  await expectScore(desktopWatcher.page, 'PhonePlayer', -100);
  await expect(
    desktopWatcher.page.getByRole('region', { name: t('board.number.guesses') }),
  ).toContainText('1920');
  // The buzzers open again for whoever is left.
  await expect(async () => {
    if (
      (await buzz(desktopPlayer.page).isVisible()) &&
      (await buzz(desktopPlayer.page).isEnabled())
    )
      return;
    await desktopHost.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('not armed yet');
  }).toPass({ timeout: 15_000 });
  await buzz(desktopPlayer.page).click();
  await answer(desktopPlayer.page, '1913');

  await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);
});
