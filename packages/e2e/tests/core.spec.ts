import { type Browser, expect, test } from '@playwright/test';
import { t } from '../support/i18n.ts';
import {
  cell,
  createGame,
  expectScore,
  join,
  next,
  type Person,
  person,
  seat,
} from '../support/table.ts';

interface Table {
  host: Person;
  oksana: Person;
  petro: Person;
  tv: Person;
}

/** A host at a desk, two players on phones and the TV, all in the room and the game started,
 *  presented through to the board with Оксана to pick first. */
async function seatTable(browser: Browser): Promise<Table> {
  const host = await person(browser, 'Ведучий', 'desktop');
  const oksana = await person(browser, 'Оксана', 'phone');
  const petro = await person(browser, 'Петро', 'phone');
  const tv = await person(browser, 'Телевізор', 'desktop');

  const link = await createGame(host, 'E2E');
  await join(oksana, link, 'player');
  await join(petro, link, 'player');
  await join(tv, link, 'watcher');
  await expect(seat(host.page, 'Оксана')).toBeVisible();
  await expect(seat(host.page, 'Петро')).toBeVisible();

  await host.page.getByRole('button', { name: t('lobby.start') }).click();
  // Card by card through the show, until the host chooses who picks first (all on 0).
  const oksanaPicksFirst = host.page.getByRole('button', { name: 'Оксана', exact: true });
  await expect(async () => {
    if (await oksanaPicksFirst.isVisible()) return;
    await host.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('still presenting');
  }).toPass({ timeout: 30_000 });
  await oksanaPicksFirst.click();

  return { host, oksana, petro, tv };
}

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
