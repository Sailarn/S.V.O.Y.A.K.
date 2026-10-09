import { expect, test } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { cell, expectScore, next, seat, seatTable, type Table } from '../support/table.ts';

/** Оксана picks «Вміст» 100, Петро buzzes first and is judged right. */
async function petroAnswersFirstQuestion({ host, oksana, petro, tv }: Table): Promise<void> {
  await cell(oksana.page, 'Вміст', 100).click();
  await next(host);
  await expect(tv.page.getByText('Скільки буде 2 + 2?', { exact: false })).toBeVisible();
  await next(host);
  await petro.page.getByRole('button', { name: t('board.buzz.armed') }).click();
  await host.page.getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) }).click();
}

test.describe('the core game', () => {
  test('a question is picked, buzzed, judged and scored on every screen', async ({ browser }) => {
    const table = await seatTable(browser);

    await petroAnswersFirstQuestion(table);

    await expectScore(table.host.page, 'Петро', 100);
    await expectScore(table.tv.page, 'Петро', 100);
    await expect(table.petro.page.getByText(t('board.buzz.won'))).toBeVisible();
    await next(table.host);
    await expect(cell(table.tv.page, 'Вміст', 100)).toHaveCount(0);
  });

  test('a player who reloads their phone is back in their seat, score and all', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    await petroAnswersFirstQuestion(table);
    await next(table.host);

    await table.petro.page.reload();

    const petroOnHost = seat(table.host.page, 'Петро');
    await expect(petroOnHost.getByRole('button', { name: t('seat.picking') })).toBeVisible();
    await expect(petroOnHost.getByRole('button', { name: t('seat.away') })).toHaveCount(0);
    await expectScore(table.tv.page, 'Петро', 100);
    await cell(table.petro.page, 'Вміст', 200).click();
    await expect(cell(table.tv.page, 'Вміст', 200)).toHaveCount(0);
  });
});
