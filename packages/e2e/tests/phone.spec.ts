// What a phone brings that a desk does not, checked in the browser rather than by hand: a
// connection that drops and comes back, a clock that is wrong, a touch screen, a slow
// network, video that must play inline, and a camera that scans the room's code.
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import readCode from 'jsqr';
import { t } from '../support/i18n.ts';
import {
  cell,
  createGame,
  DEVICES,
  next,
  openBuzzers,
  person,
  seat,
  seatTable,
  signIn,
} from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test.describe('a phone', () => {
  test('passes on a question after its connection dropped and came back, with no reload', {
    tag: '@phone',
  }, async ({ browser }) => {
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
  test('whose clock is five minutes slow has its press timed by the server clock', {
    tag: '@phone',
  }, async ({ browser }) => {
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
  test('on a slow network still loads the round’s media and says so', async ({ browser }) => {
    test.setTimeout(150_000);
    const { desktopHost } = await seatTable(browser);
    await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
    await desktopHost.page.getByRole('tab', { name: t('chat.tabs.game') }).click();
    const slowPhone = await person(browser, 'SlowPhone', 'phone');
    await slowPhone.page.goto(desktopHost.page.url());
    // The app is open; from here on the network is a slow mobile one: a third of a second
    // each way and about 400 kbit/s, with nothing in the phone's cache.
    const network = await slowPhone.page.context().newCDPSession(slowPhone.page);
    await network.send('Network.enable');
    await network.send('Network.setCacheDisabled', { cacheDisabled: true });
    await network.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 300,
      downloadThroughput: 50_000,
      uploadThroughput: 50_000,
    });

    await slowPhone.page.getByRole('button', { name: t('join.role.watcher') }).click();

    await expect(
      desktopHost.page.getByText(t('feed.preloaded', { who: 'SlowPhone', number: 1 })),
    ).toBeVisible({ timeout: 120_000 });
  });

  test('plays a question’s video inline, never full screen', { tag: '@phone' }, async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer } = table;
    await cell(desktopPlayer.page, 'Content', 500).click();
    await next(desktopHost);
    const video = phonePlayer.page.locator('video');
    await expect(video).toHaveCount(1);
    // The pack's video is H.264, which a browser built without it (some Linux builds) can't
    // play at all: there the test has nothing to check.
    const playsH264 = await video.evaluate(
      (element: HTMLVideoElement) => element.canPlayType('video/mp4; codecs="avc1.42E01E"') !== '',
    );
    test.skip(!playsH264, 'this browser build plays no H.264');

    const startedAt = await video.evaluate((element: HTMLVideoElement) => element.currentTime);
    await expect(async () => {
      const now = await video.evaluate((element: HTMLVideoElement) => element.currentTime);
      expect(now).toBeGreaterThan(startedAt);
    }).toPass();

    expect(await video.evaluate((element: HTMLVideoElement) => element.playsInline)).toBe(true);
    expect(await phonePlayer.page.evaluate(() => document.fullscreenElement)).toBeNull();
  });

  test('plays a question’s sound once the player has tapped', { tag: '@phone' }, async ({
    browser,
  }) => {
    const table = await seatTable(browser);
    const { desktopHost, desktopPlayer, phonePlayer } = table;
    await cell(desktopPlayer.page, 'Content', 400).click();
    await next(desktopHost);
    const audio = phonePlayer.page.locator('audio');

    await expect(async () => {
      const playing = await audio.evaluateAll((elements) =>
        elements.some((element) => {
          const media = element as HTMLAudioElement;
          return !media.paused && !media.muted && media.currentTime > 0;
        }),
      );
      expect(playing).toBe(true);
    }).toPass();
  });

  test('reads the room’s QR code, by its link and through the camera of the join screen', async ({
    browser,
  }, testInfo) => {
    const host = await person(browser, 'DesktopHost', 'desktop');
    const link = await createGame(host, 'QR');
    const code = host.page.getByRole('img', { name: t('share.qr') });
    const picture = testInfo.outputPath('room-qr.png');
    await code.screenshot({ path: picture });

    // The code holds the room's own link, at an address a phone on the same network reaches.
    expect(new URL(readQr(picture) ?? '').pathname).toBe(new URL(link).pathname);

    // A phone's camera sees the code: Chromium's fake camera plays the picture as its video.
    const camera = testInfo.outputPath('room-qr.y4m');
    execFileSync('ffmpeg', [
      ...['-loglevel', 'error', '-loop', '1', '-i', picture, '-t', '2'],
      ...['-vf', 'scale=320:320,pad=640:480:160:80:white', '-pix_fmt', 'yuv420p', camera],
    ]);
    const phoneBrowser = await chromium.launch({
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-video-capture=${camera}`,
      ],
    });
    const phone = await phoneBrowser.newContext({
      ...DEVICES.phone,
      baseURL: testInfo.project.use.baseURL,
      permissions: ['camera'],
    });
    await signIn(phone, 'PhonePlayer');
    const page = await phone.newPage();
    await page.goto('/join');
    await page.getByRole('button', { name: t('join.scan') }).click();

    // The scanned room opens at its role choice, the game's name above it.
    await expect(page.getByRole('button', { name: t('join.role.player') })).toBeVisible();
    await expect(page.getByText('QR', { exact: true })).toBeVisible();
    await phoneBrowser.close();
  });
});

/** The text of the QR code in a PNG picture, its pixels read by ffmpeg. */
function readQr(picture: string): string | undefined {
  const probe = execFileSync('ffprobe', [
    ...['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height'],
    ...['-of', 'csv=p=0', picture],
  ])
    .toString()
    .trim()
    .split(',')
    .map(Number);
  const [width = 0, height = 0] = probe;
  const pixels = execFileSync('ffmpeg', [
    ...['-loglevel', 'error', '-i', picture, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
  ]);
  return readCode(new Uint8ClampedArray(pixels), width, height)?.data;
}
