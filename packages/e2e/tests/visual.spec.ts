import { t } from '../support/i18n.ts';
import { createGame, join, person, seat, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

// A small screenshot set: the screens everyone sees first, in the desktop and the phone
// layout, against pictures kept in `visual.spec.ts-snapshots/`. Pictures differ between
// systems (fonts, smoothing), so the set runs on a Mac only, not in CI; after a change meant
// to show, `pnpm e2e:visual --update-snapshots` takes them again, to look at in the diff.
// What differs from game to game (the QR code, the link and its code) is masked.
test.describe('how it looks', () => {
  test('the menu, on a desk and on a phone', { tag: '@visual' }, async ({ browser }) => {
    const desk = await person(browser, 'DesktopPlayer', 'desktop');
    const phone = await person(browser, 'PhonePlayer', 'phone');

    for (const { page } of [desk, phone]) {
      await page.goto('/');
      await expect(page.getByRole('button', { name: t('menu.newGame') })).toBeVisible();
    }

    await expect(desk.page).toHaveScreenshot('menu-desk.png');
    await expect(phone.page).toHaveScreenshot('menu-phone.png');
  });

  test('the lobby, the host’s and a phone player’s', { tag: '@visual' }, async ({ browser }) => {
    const host = await person(browser, 'DesktopHost', 'desktop');
    const phone = await person(browser, 'PhonePlayer', 'phone');
    const link = await createGame(host, 'Visual');
    await join(phone, link, 'player');
    await expect(seat(host.page, 'PhonePlayer')).toBeVisible();
    const roomOnly = [
      host.page.getByRole('img', { name: t('share.qr') }),
      host.page.getByText(/\/room\//),
      host.page.getByText(/^\d{4,6}$/),
    ];

    await expect(host.page).toHaveScreenshot('lobby-host.png', { mask: roomOnly });
    await expect(phone.page).toHaveScreenshot('lobby-phone.png', {
      mask: [phone.page.getByRole('img', { name: t('share.qr') })],
    });
  });

  test('the board, on the watcher’s screen and on a phone', { tag: '@visual' }, async ({
    browser,
  }) => {
    const { desktopWatcher, phonePlayer } = await seatTable(browser);

    await expect(desktopWatcher.page).toHaveScreenshot('board-desk.png');
    await expect(phonePlayer.page).toHaveScreenshot('board-phone.png');
  });
});
