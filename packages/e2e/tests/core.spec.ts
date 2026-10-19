import { t } from '../support/i18n.ts';
import { cell, expectScore, next, seat, seatTable, type Table } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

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

  test('the host doubles a right answer with one tap', async ({ browser }) => {
    const table = await seatTable(browser);
    await cell(table.oksana.page, 'Вміст', 100).click();
    await next(table.host);
    await next(table.host);
    await table.petro.page.getByRole('button', { name: t('board.buzz.armed') }).click();

    await table.host.page.getByRole('button', { name: '2×' }).click();
    await table.host.page
      .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
      .click();

    await expectScore(table.tv.page, 'Петро', 200);
  });

  test('a wrong answer that gives the other away ends the question, nobody else let in', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    await cell(table.oksana.page, 'Вміст', 100).click();
    await next(table.host);
    await next(table.host);
    await table.petro.page.getByRole('button', { name: t('board.buzz.armed') }).click();

    await table.host.page.getByRole('button', { name: t('board.judge.rejectAndClose') }).click();

    await expectScore(table.tv.page, 'Петро', -100);
    await expect(
      table.oksana.page.getByRole('button', { name: t('board.buzz.armed') }),
    ).toHaveCount(0);
    await next(table.host);
    await expect(cell(table.tv.page, 'Вміст', 100)).toHaveCount(0);
  });

  test('a question skipped by mistake is given to a player from its line in the chat', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { host } = table;
    await cell(table.oksana.page, 'Вміст', 100).click();
    await next(host);
    await next(host);
    // The buzzers are open before the host moves on, or «Далі» would only open them.
    await expect(
      table.petro.page.getByRole('button', { name: t('board.buzz.armed') }),
    ).toBeEnabled();
    await next(host);

    await host.page.getByRole('button', { name: t('chat.title') }).click();
    await host.page.getByRole('button', { name: t('feed.unscored.award') }).click();
    const card = host.page.getByRole('dialog');
    await card.getByRole('button', { name: 'Петро', exact: true }).click();
    await card.getByRole('button', { name: t('feed.unscored.apply') }).click();

    await expectScore(table.tv.page, 'Петро', 100);
  });

  test('a buzz shows at once on the phone, and gives the button back if no verdict comes', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { page } = table.petro;
    // What the server says to Петро can be held back, as a slow network would.
    let deaf = false;
    await page.routeWebSocket('**/ws', (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        if (!deaf) socket.send(message);
      });
    });
    await page.reload();
    await cell(table.oksana.page, 'Вміст', 100).click();
    await next(table.host);
    await next(table.host);
    const armed = page.getByRole('button', { name: t('board.buzz.armed') });
    await expect(armed).toBeEnabled();

    deaf = true;
    await armed.click();

    await expect(page.getByRole('button', { name: t('board.buzz.pressed') })).toBeVisible();
    await expect(armed).toBeEnabled({ timeout: 4_000 });
  });

  test('a phone back from the background, its connection dead, is back in the game by itself', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { page } = table.petro;
    // Петро's connections go through a relay the test can silence, as a phone in the
    // background does: its page still thinks it is connected, the server knows it is gone.
    let silenced: Array<() => void> = [];
    await page.routeWebSocket('**/ws', (socket) => {
      const server = socket.connectToServer();
      let live = true;
      socket.onMessage((message) => {
        if (live) server.send(message);
      });
      server.onMessage((message) => {
        if (live) socket.send(message);
      });
      // A dead connection in the background never tells the page: the server's side closing
      // is not passed on, so the page goes on thinking it is connected.
      server.onClose(() => undefined);
      silenced.push(() => {
        live = false;
        void server.close();
      });
    });
    await page.reload();
    const petroOnHost = seat(table.host.page, 'Петро');
    await expect(petroOnHost.getByRole('button', { name: t('seat.away') })).toHaveCount(0);

    for (const silence of silenced) silence();
    silenced = [];
    await expect(petroOnHost.getByRole('button', { name: t('seat.away') })).toBeVisible();
    // The game pauses for him once the grace is up; only then does he come back.
    const resume = table.host.page.getByRole('button', { name: t('hostPause.resume') });
    await expect(resume).toBeVisible();
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

    await expect(petroOnHost.getByRole('button', { name: t('seat.away') })).toHaveCount(0);
    // With him back, the host carries on.
    await resume.click();
    await cell(table.oksana.page, 'Вміст', 100).click();
    await next(table.host);
    await expect(page.getByText('Скільки буде 2 + 2?', { exact: false })).toBeVisible();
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
