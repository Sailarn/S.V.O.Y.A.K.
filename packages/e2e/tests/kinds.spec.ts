import type { Page } from '@playwright/test';
import { TEST_PACK } from '../support/globalSetup.ts';
import { t } from '../support/i18n.ts';
import {
  cell,
  expectScore,
  goToRound,
  hold,
  nextUntil,
  seat,
  seatTable,
  typeScore,
  verdictButton,
} from '../support/table.ts';
import { expect, test } from '../support/test.ts';

// The question kinds beyond a plain buzz-and-say, each played through by the table.
test.describe('a question', () => {
  test('with lettered options is answered by tapping one, and the game judges it', async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(browser);
    await cell(desktopPlayer.page, 'Answers', 100).click();
    const buzzer = desktopPlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    await nextUntil(desktopHost, desktopHost.page.getByText('Kyiv').first());
    await nextUntil(desktopHost, buzzer);
    await buzzer.click();

    await desktopPlayer.page.getByRole('button', { name: 'A', exact: true }).click();

    await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);
  });

  test('@phone with lettered options and the falling price on is worth less after a wrong one', async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(
      browser,
      TEST_PACK,
      { rule: t('newGame.fallingPrice') },
    );
    const buzzerOf = (page: Page) =>
      page.getByRole('button', { name: t('board.buzz.armed'), exact: true });
    await cell(desktopPlayer.page, 'Answers', 100).click();
    await nextUntil(desktopHost, desktopHost.page.getByText('Kyiv').first());
    await nextUntil(desktopHost, buzzerOf(desktopPlayer.page));
    await buzzerOf(desktopPlayer.page).click();
    await desktopPlayer.page.getByRole('button', { name: 'B', exact: true }).click();
    await expectScore(desktopWatcher.page, 'DesktopPlayer', -100);

    await expect(phonePlayer.page.getByText('75', { exact: true })).toBeVisible();
    await expect(desktopWatcher.page.getByText('75', { exact: true })).toBeVisible();
    await nextUntil(desktopHost, buzzerOf(phonePlayer.page));
    await buzzerOf(phonePlayer.page).click();
    await phonePlayer.page.getByRole('button', { name: 'A', exact: true }).click();

    await expectScore(desktopWatcher.page, 'PhonePlayer', 75);
  });

  test('with no risk is the picker’s alone, and a wrong answer costs nothing', async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(browser);
    await cell(desktopPlayer.page, 'Answers', 500).click();
    const reject = desktopHost.page.getByRole('button', {
      name: `${t('board.judge.reject')} 0`,
      exact: true,
    });
    await nextUntil(desktopHost, reject);
    // A right answer would pay double.
    await expect(
      desktopHost.page.getByRole('button', {
        name: `${t('board.judge.accept')} +1000`,
        exact: true,
      }),
    ).toBeVisible();

    await reject.click();

    await expectScore(desktopWatcher.page, 'DesktopPlayer', 0);
  });

  test('@phone with a point on a picture is answered by tapping the spot, and its answer opens full screen with the taps', async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
    await cell(desktopPlayer.page, 'Answers', 600).click();
    const buzzer = desktopPlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    await nextUntil(desktopHost, buzzer);
    await buzzer.click();

    await expect(desktopPlayer.page.getByText(t('board.point.choose'))).toBeVisible();
    // The yellow square sits at 75% across and 70% down the picture.
    const picture = await desktopPlayer.page.evaluate(() => {
      const largest = [...document.images]
        .map((image) => image.getBoundingClientRect())
        .sort((one, other) => other.width * other.height - one.width * one.height)[0];
      return largest
        ? { x: largest.x, y: largest.y, width: largest.width, height: largest.height }
        : null;
    });
    await desktopPlayer.page.mouse.click(
      (picture?.x ?? 0) + (picture?.width ?? 0) * 0.75,
      (picture?.y ?? 0) + (picture?.height ?? 0) * 0.7,
    );
    await desktopPlayer.page
      .getByRole('button', { name: t('board.point.answer'), exact: true })
      .click();

    await expectScore(desktopWatcher.page, 'DesktopPlayer', 600);
    // The map is read up close: on a TV and on a phone it opens full screen, the tap on it.
    for (const { page } of [desktopWatcher, phonePlayer]) {
      await page.getByRole('button', { name: t('board.point.fullScreen') }).click();
      const full = page.getByRole('dialog', { name: t('board.point.fullScreen') });
      await expect(full.getByRole('img', { name: 'DesktopPlayer', exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(full).toHaveCount(0);
    }
  });
});

test.describe('in the second round, a question', () => {
  test('that is a cat in the bag goes to the player the picker hands it to', async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, desktopWatcher } = await seatTable(browser);
    await goToRound(desktopHost, 2, 'Specials');
    await cell(desktopPlayer.page, 'Cats', 100).click();
    const handTo = desktopPlayer.page.getByRole('button', { name: /^PhonePlayer 0/ });
    await nextUntil(desktopHost, handTo);

    await handTo.click();
    const accept = desktopHost.page.getByRole('button', {
      name: new RegExp(`^${t('board.judge.accept')}`),
    });
    // The question is read out by itself; a «Next» now would skip past the answer.
    await accept.click({ timeout: 30_000 });

    await expectScore(desktopWatcher.page, 'PhonePlayer', 100);
    await expectScore(desktopWatcher.page, 'DesktopPlayer', 0);
  });

  test('at auction goes to the highest bid, and is worth the bid', async ({ browser }) => {
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
    await typeScore(desktopHost, { name: 'DesktopPlayer', score: 300 });
    await typeScore(desktopHost, { name: 'PhonePlayer', score: 500 });
    await goToRound(desktopHost, 2, 'Specials');
    await cell(desktopPlayer.page, 'Stakes', 100).click();
    const bid = desktopPlayer.page.getByRole('button', {
      name: new RegExp(`^${t('board.stake.bid', { amount: '\\d+' })}$`),
    });
    await nextUntil(desktopHost, bid);

    await expect(desktopPlayer.page.getByText(t('board.turn.yours.bid'))).toBeVisible();

    await bid.click();
    // The turn is the next bidder's on every screen: the line says so, the seat is marked.
    await expect(phonePlayer.page.getByText(t('board.turn.yours.bid'))).toBeVisible();
    await expect(
      desktopWatcher.page.getByText(`PhonePlayer ${t('board.turn.theirs.bid')}`),
    ).toBeVisible();
    await expect(
      seat(desktopWatcher.page, 'PhonePlayer').getByRole('button', { name: t('seat.turns.bid') }),
    ).toBeVisible();
    await expect(desktopHost.page.getByText(t('board.turn.hostToo'))).toBeVisible();
    await phonePlayer.page.getByRole('button', { name: t('board.stake.pass') }).click();
    const accept = desktopHost.page.getByRole('button', {
      name: new RegExp(`^${t('board.judge.accept')}`),
    });
    // The question is read out by itself; a «Next» now would skip past the answer.
    await accept.click({ timeout: 30_000 });

    await expectScore(desktopWatcher.page, 'DesktopPlayer', 400);
  });

  test('at auction opens by itself for a picker with fewer points than its price', async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
    await typeScore(desktopHost, { name: 'PhonePlayer', score: 500 });
    await goToRound(desktopHost, 2, 'Specials');
    await cell(desktopPlayer.page, 'Stakes', 100).click();

    const pass = phonePlayer.page.getByRole('button', { name: t('board.stake.pass') });
    await nextUntil(desktopHost, pass);
    await expect(
      desktopWatcher.page.getByText(
        t('board.stake.highBid', { name: 'DesktopPlayer', amount: 100 }),
      ),
    ).toBeVisible();
    await pass.click();
    await verdictButton(desktopHost.page, 'reject', 100).click({ timeout: 30_000 });

    await expectScore(desktopWatcher.page, 'DesktopPlayer', -100);
  });

  test('with stakes for everyone shows only once all have staked', async ({ browser }) => {
    const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
    for (const name of ['DesktopPlayer', 'PhonePlayer']) {
      await typeScore(desktopHost, { name, score: 50 });
    }
    await goToRound(desktopHost, 2, 'Specials');
    await cell(desktopPlayer.page, 'Stakes', 400).click();
    const staking = desktopHost.page.getByText(t('board.stakeAll.staking'));
    await nextUntil(desktopHost, staking);
    const question = desktopHost.page.getByText('How many months are in a year?');
    const stake = (page: typeof desktopPlayer.page) =>
      page.getByRole('button', { name: t('board.stakeAll.place', { amount: 0 }), exact: true });

    await stake(desktopPlayer.page).click();
    await expect(
      desktopHost.page.getByText(t('board.stakeAll.staked', { name: 'DesktopPlayer' })),
    ).toBeVisible();
    await expect(
      desktopHost.page.getByText(t('board.stakeAll.thinking', { name: 'PhonePlayer' })),
    ).toBeVisible();
    await expect(question).toBeHidden();
    await stake(phonePlayer.page).click();

    await nextUntil(desktopHost, question);
  });
});

test('a player with no points is not asked for a stake, and the host skips a slow one for 1 point', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  await typeScore(desktopHost, { name: 'PhonePlayer', score: 50 });
  await goToRound(desktopHost, 2, 'Specials');
  await cell(desktopPlayer.page, 'Stakes', 400).click();
  await nextUntil(desktopHost, desktopHost.page.getByText(t('board.stakeAll.staking')));
  // With nothing to stake, DesktopPlayer is not asked.
  await expect(
    desktopHost.page.getByText(t('board.stakeAll.staked', { name: 'DesktopPlayer' })),
  ).toBeVisible();
  const skip = desktopHost.page.getByRole('button', {
    name: t('board.stakeAll.skipPlayer', { name: 'PhonePlayer' }),
  });

  // Let go too soon, it does nothing but say it wants holding.
  await skip.click();
  await expect(desktopHost.page.getByText(t('hold.hint'))).toBeVisible();
  await expect(skip).toBeVisible();
  await hold(skip);

  // Neither is out: both are judged like everyone, for what was put down for them, and the
  // last verdict ends the question.
  const answer = phonePlayer.page.getByLabel(t('board.write.label'), { exact: true });
  await nextUntil(desktopHost, answer);
  await answer.fill('Twelve');
  await phonePlayer.page.getByRole('button', { name: t('board.write.send') }).click();
  for (const name of [/^PhonePlayer/, /^DesktopPlayer/]) {
    await desktopHost.page.getByRole('button', { name }).click();
    await desktopHost.page
      .getByRole('button', { name: new RegExp(`^${t('board.judge.accept')}`) })
      .click();
  }

  await expectScore(desktopWatcher.page, 'PhonePlayer', 51);
  await expectScore(desktopWatcher.page, 'DesktopPlayer', 0);
});

test('the host pauses the game for everyone, and resumes it', async ({ browser }) => {
  const { desktopHost, phonePlayer } = await seatTable(browser);
  const paused = phonePlayer.page.getByText(t('pauseScreen.byHost'));

  await desktopHost.page.getByRole('button', { name: t('hostPause.pause'), exact: true }).click();
  await expect(paused).toBeVisible();
  await desktopHost.page.getByRole('button', { name: t('hostPause.resume'), exact: true }).click();

  await expect(paused).toBeHidden();
});
