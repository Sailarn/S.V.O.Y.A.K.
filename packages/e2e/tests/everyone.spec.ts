import { t } from '../support/i18n.ts';
import { cell, expectScore, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('the host judges everyone’s answers as they come, silently, and sums up at will, as in SIGame', async ({
  browser,
}) => {
  const { host, oksana, petro, tv } = await seatTable(browser);
  const answer = (page: typeof oksana.page) => page.getByLabel(t('board.write.label'));
  // «Ставки» is the second round's.
  await host.page.getByRole('button', { name: t('tools.short') }).click();
  await host.page.getByRole('button', { name: new RegExp(t('tools.items.round.title')) }).click();
  await host.page
    .getByRole('button', {
      name: new RegExp(t('tools.rounds.round', { number: 2, name: 'Особливі' })),
    })
    .click();
  await host.page.getByRole('button', { name: t('tools.rounds.go'), exact: true }).click();
  await host.page.keyboard.press('Escape');
  await cell(oksana.page, 'Ставки', 300).click();
  // Card by card to the question, until everyone is writing.
  await expect(async () => {
    if ((await answer(petro.page).isVisible()) && (await answer(petro.page).isEditable())) return;
    await host.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('not writing yet');
  }).toPass({ timeout: 30_000 });
  await answer(oksana.page).fill('Марс');
  await oksana.page.getByRole('button', { name: t('board.write.send') }).click();
  await expect(host.page.getByText('«Марс»').first()).toBeVisible();

  // Оксана is judged while Петро still writes: the table sees nothing of it.
  await host.page.getByRole('button', { name: /^Оксана/ }).click();
  await host.page.getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) }).click();
  await expect(host.page.getByRole('button', { name: /^Оксана/ })).toContainText(
    t('board.judge.accept'),
  );
  await expectScore(tv.page, 'Оксана', 0);

  // Ending the writing moves on to judging, never past the question.
  await host.page.getByRole('button', { name: t('board.everyone.endWriting') }).click();
  await expect(answer(petro.page)).not.toBeEditable();
  await host.page.getByRole('button', { name: t('board.everyone.finish') }).click();

  await expectScore(tv.page, 'Оксана', 300);
  await expect(host.page.getByRole('button', { name: t('board.next'), exact: true })).toBeVisible();
});
