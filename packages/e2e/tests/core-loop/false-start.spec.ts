// spec: handbook/qa/test-cases.md TC-06

import { TEST_PACK } from '../../support/globalSetup.ts';
import { t } from '../../support/i18n.ts';
import { cell, expectScore, next, seatTable } from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

/** The longest lock there is: on a busy machine the steps inside it outlast the usual 3 seconds. */
const LOCK_SECONDS = 10;

test.describe('the core game loop', () => {
  test('@phone a press before the buzzers open is a false start that locks the button', async ({
    browser,
  }) => {
    const table = await seatTable(browser, TEST_PACK, { falseStartSeconds: LOCK_SECONDS });
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const judgePad = desktopHost.page.getByRole('group', { name: t('board.judge.multiplier') });
    const phoneEarly = phonePlayer.page.getByRole('button', { name: t('board.buzz.early') });
    const desktopEarly = desktopPlayer.page.getByRole('button', { name: t('board.buzz.early') });
    const phonePenalty = phonePlayer.page.getByRole('button', { name: t('board.buzz.penalty') });
    const phoneArmed = phonePlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    const desktopArmed = desktopPlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });

    // 1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" once.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    for (const early of [phoneEarly, desktopEarly]) {
      await expect(early).toBeEnabled();
      await expect(early).toHaveText(t('board.buzz.armed'));
      // An outline until the signal: nothing fills the button yet.
      await expect(early).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      // Its name starts with the label it shows (WCAG 2.5.3): the regression check for bug #3.
      await expect(early).toHaveAccessibleName(new RegExp(`^${t('board.buzz.armed')}`));
    }

    // 2. PhonePlayer presses the buzzer.
    await phoneEarly.click();
    await expect(phonePenalty).toBeDisabled();
    await expect(desktopEarly).toBeEnabled();
    await expect(judgePad).toHaveCount(0);

    // 3. Within the lock, DesktopHost opens the buzzers and PhonePlayer presses again.
    await next(desktopHost);
    await expect(desktopArmed).toBeEnabled();
    await expect(desktopArmed).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await phonePenalty.click({ force: true });
    await expect(phonePenalty).toBeDisabled();
    await expect(judgePad).toHaveCount(0);

    // 4. Wait until the lock has run out.
    await expect(phoneArmed).toBeEnabled({ timeout: (LOCK_SECONDS + 2) * 1_000 });

    // 5. PhonePlayer presses "Buzz in!".
    await phoneArmed.click();
    await expect(
      desktopHost.page.getByRole('complementary').getByText('PhonePlayer', { exact: true }),
    ).toBeVisible();
    await expect(
      desktopPlayer.page.getByRole('button', { name: t('board.buzz.lost') }),
    ).toBeDisabled();
    await expectScore(desktopHost.page, 'DesktopPlayer', 0);
    await expectScore(desktopHost.page, 'PhonePlayer', 0);
  });

  test('@phone a pause holds a false start’s lock still, and it runs on after', async ({
    browser,
  }) => {
    const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
    const penalty = phonePlayer.page.getByRole('button', { name: t('board.buzz.penalty') });
    const early = phonePlayer.page.getByRole('button', { name: t('board.buzz.early') });
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await early.click();
    await expect(penalty).toBeDisabled();

    await desktopHost.page.getByRole('button', { name: t('hostPause.pause'), exact: true }).click();
    await expect(phonePlayer.page.getByText(t('pauseScreen.byHost'))).toBeVisible();
    // Longer than the whole 3-second lock: without the pause it would be over.
    await phonePlayer.page.waitForTimeout(3_500);
    await expect(penalty).toBeVisible();

    await desktopHost.page
      .getByRole('button', { name: t('hostPause.resume'), exact: true })
      .click();
    await expect(early).toBeEnabled({ timeout: 5_000 });
  });
});
