// spec: handbook/qa/test-cases.md TC-03
import { t } from '../../support/i18n.ts';
import {
  cell,
  expectScore,
  MINUS,
  next,
  seat,
  seatTable,
  verdictButton,
} from '../../support/table.ts';
import { expect, test } from '../../support/test.ts';

test.describe('the core game loop', () => {
  test('a wrong answer costs points and lets the other player in', async ({ browser }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = table;
    const desktopPages = [desktopHost.page, desktopPlayer.page, desktopWatcher.page];
    const hostPanel = desktopHost.page.getByRole('complementary');
    const pressTime = new RegExp(`^${t('seat.pressSeconds', { seconds: '\\d+\\.\\d+' })}$`);

    // 1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    await cell(desktopPlayer.page, 'Content', 100).click();
    await next(desktopHost);
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    await next(desktopHost);
    const phoneBuzz = phonePlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    const desktopBuzz = desktopPlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    await expect(phoneBuzz).toBeEnabled();
    await expect(desktopBuzz).toBeEnabled();

    // 2. PhonePlayer presses "Buzz in!".
    await phoneBuzz.click();
    await expect(hostPanel.getByText('PhonePlayer', { exact: true })).toBeVisible();

    // 3. DesktopHost clicks "Wrong -100".
    await verdictButton(desktopHost.page, 'reject', 100).click();
    for (const page of desktopPages) {
      await expectScore(page, 'PhonePlayer', -100);
      await expect(
        seat(page, 'PhonePlayer').getByText(`${MINUS}100`, { exact: true }).last(),
      ).toBeVisible();
    }
    await expect(
      phonePlayer.page.getByRole('button', { name: t('board.buzz.pass'), exact: true }),
    ).toBeDisabled();
    await expect(
      phonePlayer.page.getByRole('button', { name: t('board.buzz.wrong') }),
    ).toBeDisabled();
    await expect(desktopWatcher.page.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
    await expect(desktopWatcher.page.getByText(t('board.reveal'), { exact: true })).toHaveCount(0);
    await expect(
      desktopHost.page.getByRole('button', { name: t('board.next'), exact: true }),
    ).toBeVisible();

    // 4. DesktopHost clicks "Next".
    await next(desktopHost);
    await expect(desktopBuzz).toBeEnabled();
    await expect(
      phonePlayer.page.getByRole('button', { name: t('board.buzz.wrong') }),
    ).toBeVisible();

    // 5. DesktopPlayer presses "Buzz in!".
    await desktopBuzz.click();
    await expect(hostPanel.getByText('DesktopPlayer', { exact: true })).toBeVisible();
    await expect(hostPanel.getByRole('button', { name: '1×' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(seat(desktopHost.page, 'DesktopPlayer').getByText(pressTime)).toBeVisible();

    // 6. DesktopHost clicks "Right +100".
    await verdictButton(desktopHost.page, 'accept', 100).click();
    for (const page of [desktopPlayer.page, phonePlayer.page, desktopWatcher.page]) {
      await expect(page.getByText('4', { exact: true })).toBeVisible();
    }
    await expect(desktopPlayer.page.getByText(t('board.buzz.won'))).toBeVisible();
    for (const page of desktopPages) {
      await expectScore(page, 'DesktopPlayer', 100);
      await expectScore(page, 'PhonePlayer', -100);
    }

    // 7. DesktopHost clicks "Next".
    await next(desktopHost);
    for (const page of desktopPages) {
      await expect(cell(page, 'Content', 100)).toHaveCount(0);
      await expect(
        seat(page, 'DesktopPlayer').getByRole('button', { name: t('seat.turns.pick') }),
      ).toBeVisible();
    }
  });
});
