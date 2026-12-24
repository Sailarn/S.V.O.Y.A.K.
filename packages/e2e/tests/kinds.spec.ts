import { t } from '../support/i18n.ts';
import { cell, expectScore, goToRound, nextUntil, seat, seatTable } from '../support/table.ts';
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
      await expect(full.getByText('DesktopPlayer', { exact: true })).toBeVisible();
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

    await expectScore(desktopWatcher.page, 'DesktopPlayer', 100);
  });

  test('with stakes for everyone shows only once all have staked', async ({ browser }) => {
    const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
    await goToRound(desktopHost, 2, 'Specials');
    await cell(desktopPlayer.page, 'Stakes', 400).click();
    const staking = desktopHost.page.getByText(t('board.stakeAll.staking'));
    await nextUntil(desktopHost, staking);
    const question = desktopHost.page.getByText('How many months are in a year?');
    // On 0 points each, the only stake is 0.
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

test('the host pauses the game for everyone, and resumes it', async ({ browser }) => {
  const { desktopHost, phonePlayer } = await seatTable(browser);
  const paused = phonePlayer.page.getByText(t('pauseScreen.byHost'));

  await desktopHost.page.getByRole('button', { name: t('hostPause.pause'), exact: true }).click();
  await expect(paused).toBeVisible();
  await desktopHost.page.getByRole('button', { name: t('hostPause.resume'), exact: true }).click();

  await expect(paused).toBeHidden();
});
