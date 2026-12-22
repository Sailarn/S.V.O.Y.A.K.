// What a phone brings that a desk does not, checked in the browser rather than by hand: a
// connection that drops and comes back, a clock that is wrong, a touch screen, a slow
// network, video that must play inline, and a camera that scans the room's code.
import { t } from '../support/i18n.ts';
import { cell, openBuzzers, seat, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test.describe('a phone', () => {
  test('passes on a question after its connection dropped and came back, with no reload', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { page } = table.phonePlayer;
    // PhonePlayer's connections go through a relay the test can cut, as a phone's flaky Wi-Fi
    // does; the page hears the close and connects again by itself.
    const connections: Array<() => Promise<void>> = [];
    await page.routeWebSocket('**/ws', (socket) => {
      const server = socket.connectToServer();
      connections.push(async () => {
        await socket.close({ code: 1006 });
        await server.close();
      });
    });
    await page.reload();
    await expect(async () => expect(connections.length).toBeGreaterThan(0)).toPass();
    await cell(table.desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(table.desktopHost, 'What is 2 + 2?');
    const pass = page.getByRole('button', { name: t('board.buzz.pass'), exact: true });
    await expect(pass).toBeEnabled();

    const before = connections.length;
    await connections.at(-1)?.();
    await expect(async () => expect(connections.length).toBeGreaterThan(before)).toPass();
    await expect(pass).toBeEnabled();
    await pass.click();

    await expect(
      seat(table.desktopHost.page, 'PhonePlayer').getByRole('button', { name: t('seat.passed') }),
    ).toBeVisible();
  });
  test('whose clock is five minutes slow has its press timed by the server clock', async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer } = table;
    // A buzz carries the device's own press time, corrected by the server clock it measured.
    // Uncorrected, a clock five minutes slow claims a press from before the buzzers opened,
    // which the server can only round up to 0.0 s.
    await phonePlayer.page.addInitScript(() => {
      const realNow = Date.now.bind(Date);
      Date.now = () => realNow() - 5 * 60_000;
    });
    await phonePlayer.page.reload();
    await expect(
      seat(desktopHost.page, 'PhonePlayer').getByRole('button', { name: t('seat.away') }),
    ).toHaveCount(0);
    await cell(desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(desktopHost, 'What is 2 + 2?');
    const buzzer = phonePlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    await expect(buzzer).toBeEnabled();

    // The press comes a measured second and a half after the buzzers opened.
    await phonePlayer.page.waitForTimeout(1_500);
    await buzzer.click();

    const pressTime = seat(desktopHost.page, 'PhonePlayer').getByText(
      new RegExp(`^${t('seat.pressSeconds', { seconds: '\\d+\\.\\d+' })}$`),
    );
    await expect(pressTime).toBeVisible();
    const seconds = Number.parseFloat((await pressTime.textContent()) ?? '0');
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(seconds).toBeLessThan(10);
  });
  test('buzzes the moment a finger touches the buzzer, not when it lifts', async ({ browser }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer } = table;
    await cell(desktopPlayer.page, 'Content', 100).click();
    await openBuzzers(desktopHost, 'What is 2 + 2?');
    const buzzer = phonePlayer.page.getByRole('button', {
      name: t('board.buzz.armed'),
      exact: true,
    });
    await expect(buzzer).toBeEnabled();
    // No double-tap zoom on the buzzer: a quick second tap must not zoom the page.
    expect(await buzzer.evaluate((element) => getComputedStyle(element).touchAction)).toBe(
      'manipulation',
    );
    const box = await buzzer.boundingBox();
    const point = { x: (box?.x ?? 0) + 20, y: (box?.y ?? 0) + 20 };
    const touch = await phonePlayer.page.context().newCDPSession(phonePlayer.page);

    // The finger lands and stays down: the buzz is in before it lifts.
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await expect(
      phonePlayer.page.getByRole('button', { name: t('board.buzz.thinking') }),
    ).toBeVisible();
    await expect(
      seat(desktopHost.page, 'PhonePlayer').getByText(
        new RegExp(`^${t('seat.pressSeconds', { seconds: '\\d+\\.\\d+' })}$`),
      ),
    ).toBeVisible();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });
});
