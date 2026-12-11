import { t } from '../support/i18n.ts';
import { cell, expectScore, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('the host judges everyone’s answers as they come, silently, and sums up at will, as in SIGame', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  const answer = (page: typeof desktopPlayer.page) =>
    page.getByLabel(t('board.write.label'), { exact: true });
  // «Stakes» is the second round's.
  await desktopHost.page.getByRole('button', { name: t('tools.short') }).click();
  await desktopHost.page
    .getByRole('button', { name: new RegExp(t('tools.items.round.title')) })
    .click();
  await desktopHost.page
    .getByRole('button', {
      name: new RegExp(t('tools.rounds.round', { number: 2, name: 'Specials' })),
    })
    .click();
  await desktopHost.page.getByRole('button', { name: t('tools.rounds.go'), exact: true }).click();
  await desktopHost.page.keyboard.press('Escape');
  await cell(desktopPlayer.page, 'Stakes', 300).click();
  // Card by card to the question, until everyone is writing.
  await expect(async () => {
    if (
      (await answer(phonePlayer.page).isVisible()) &&
      (await answer(phonePlayer.page).isEditable())
    )
      return;
    await desktopHost.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('not writing yet');
  }).toPass({ timeout: 30_000 });
  await answer(desktopPlayer.page).fill('Mars');
  await desktopPlayer.page.getByRole('button', { name: t('board.write.send') }).click();
  await expect(desktopHost.page.getByText('«Mars»').first()).toBeVisible();

  // DesktopPlayer is judged while PhonePlayer still writes: the table sees nothing of it.
  await desktopHost.page.getByRole('button', { name: /^DesktopPlayer/ }).click();
  await desktopHost.page
    .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
    .click();
  await expect(desktopHost.page.getByRole('button', { name: /^DesktopPlayer/ })).toContainText(
    t('board.judge.accept'),
  );
  await expectScore(desktopWatcher.page, 'DesktopPlayer', 0);

  // Ending the writing moves on to judging, never past the question.
  await desktopHost.page.getByRole('button', { name: t('board.everyone.endWriting') }).click();
  await expect(answer(phonePlayer.page)).not.toBeEditable();
  await desktopHost.page.getByRole('button', { name: t('board.everyone.finish') }).click();

  await expectScore(desktopWatcher.page, 'DesktopPlayer', 300);
  await expect(
    desktopHost.page.getByRole('button', { name: t('board.next'), exact: true }),
  ).toBeVisible();
});
