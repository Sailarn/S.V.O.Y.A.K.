import { t } from '../support/i18n.ts';
import {
  cell,
  expectScore,
  next,
  openBuzzers,
  seat,
  seatTable,
  type Table,
} from '../support/table.ts';
import { expect, test } from '../support/test.ts';

/** DesktopPlayer picks «Content» 100, PhonePlayer buzzes first and is judged right. */
async function phonePlayerAnswersFirstQuestion({
  desktopHost,
  desktopPlayer,
  phonePlayer,
  desktopWatcher,
}: Table): Promise<void> {
  await cell(desktopPlayer.page, 'Content', 100).click();
  await next(desktopHost);
  await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
  await next(desktopHost);
  await phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }).click();
  await desktopHost.page
    .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
    .click();
}

test.describe('the core game', () => {
  test('a question is picked, buzzed, judged and scored on every screen', {
    tag: '@smoke',
  }, async ({ browser }) => {
    const table = await seatTable(browser);

    await phonePlayerAnswersFirstQuestion(table);

    await expectScore(table.desktopHost.page, 'PhonePlayer', 100);
    await expectScore(table.desktopWatcher.page, 'PhonePlayer', 100);
    await expect(table.phonePlayer.page.getByText(t('board.buzz.won'))).toBeVisible();
    await next(table.desktopHost);
    await expect(cell(table.desktopWatcher.page, 'Content', 100)).toHaveCount(0);
  });

  test("the watcher's screen follows the question with no control of its own (TC-14)", async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(browser);
    const watcher = desktopWatcher.page;
    const controls = [
      t('board.next'),
      t('hostPause.pause'),
      t('tools.short'),
      t('board.buzz.armed'),
    ];

    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await next(desktopHost);

    await expect(watcher.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    // The same controls are there, on the screens that have them.
    await expect(
      desktopHost.page.getByRole('button', { name: t('board.next'), exact: true }),
    ).toBeVisible();
    await expect(
      desktopPlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
    ).toBeVisible();
    for (const name of controls) {
      await expect(watcher.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await expect(
      watcher.getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) }),
    ).toHaveCount(0);
  });

  test('the host doubles a right answer with one tap', async ({ browser }) => {
    const table = await seatTable(browser);
    await cell(table.desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(table.desktopHost, 'What is 2 + 2?');
    await table.phonePlayer.page
      .getByRole('button', { name: t('board.buzz.armed'), exact: true })
      .click();

    await table.desktopHost.page.getByRole('button', { name: '2×' }).click();
    await table.desktopHost.page
      .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
      .click();

    await expectScore(table.desktopWatcher.page, 'PhonePlayer', 200);
  });

  test('a wrong answer that gives the other away ends the question, nobody else let in', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    await cell(table.desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(table.desktopHost, 'What is 2 + 2?');
    await table.phonePlayer.page
      .getByRole('button', { name: t('board.buzz.armed'), exact: true })
      .click();

    await table.desktopHost.page
      .getByRole('button', { name: t('board.judge.rejectAndClose') })
      .click();

    await expectScore(table.desktopWatcher.page, 'PhonePlayer', -100);
    await expect(
      table.desktopPlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
    ).toHaveCount(0);
    await next(table.desktopHost);
    await expect(cell(table.desktopWatcher.page, 'Content', 100)).toHaveCount(0);
  });

  test('a question skipped by mistake is given to a player from its line in the chat', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { desktopHost } = table;
    await cell(table.desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(desktopHost, 'What is 2 + 2?');
    // The buzzers are open before the host moves on, or «Next» would only open them.
    await expect(
      table.phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
    ).toBeEnabled();
    await next(desktopHost);

    await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
    await desktopHost.page.getByRole('button', { name: t('feed.unscored.award') }).click();
    const card = desktopHost.page.getByRole('dialog');
    await card.getByRole('button', { name: 'PhonePlayer', exact: true }).click();
    await card.getByRole('button', { name: t('feed.unscored.apply') }).click();

    await expectScore(table.desktopWatcher.page, 'PhonePlayer', 100);
  });

  test('a buzz shows at once on the phone, and gives the button back if no verdict comes', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { page } = table.phonePlayer;
    // What the server says to PhonePlayer can be held back, as a slow network would.
    let deaf = false;
    await page.routeWebSocket('**/ws', (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        if (!deaf) socket.send(message);
      });
    });
    await page.reload();
    await cell(table.desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(table.desktopHost, 'What is 2 + 2?');
    const armed = page.getByRole('button', { name: t('board.buzz.armed'), exact: true });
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
    const { page } = table.phonePlayer;
    // PhonePlayer's connections go through a relay the test can silence, as a phone in the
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
    const phonePlayerOnHost = seat(table.desktopHost.page, 'PhonePlayer');
    await expect(phonePlayerOnHost.getByRole('button', { name: t('seat.away') })).toHaveCount(0);

    for (const silence of silenced) silence();
    silenced = [];
    await expect(phonePlayerOnHost.getByRole('button', { name: t('seat.away') })).toBeVisible();
    // The game pauses for PhonePlayer once the grace is up; only then do they come back.
    const resume = table.desktopHost.page.getByRole('button', { name: t('hostPause.resume') });
    await expect(resume).toBeVisible();
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

    await expect(phonePlayerOnHost.getByRole('button', { name: t('seat.away') })).toHaveCount(0);
    // With PhonePlayer back, the host carries on.
    await resume.click();
    await cell(table.desktopPlayer.page, 'Content', 100).click();
    await next(table.desktopHost);
    await expect(page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
  });

  test('a player who reloads their phone is back in their seat, score and all', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    await phonePlayerAnswersFirstQuestion(table);
    await next(table.desktopHost);

    await table.phonePlayer.page.reload();

    const phonePlayerOnHost = seat(table.desktopHost.page, 'PhonePlayer');
    await expect(
      phonePlayerOnHost.getByRole('button', { name: t('seat.turns.pick') }),
    ).toBeVisible();
    await expect(phonePlayerOnHost.getByRole('button', { name: t('seat.away') })).toHaveCount(0);
    await expectScore(table.desktopWatcher.page, 'PhonePlayer', 100);
    await cell(table.phonePlayer.page, 'Content', 200).click();
    await expect(cell(table.desktopWatcher.page, 'Content', 200)).toHaveCount(0);
  });
});
