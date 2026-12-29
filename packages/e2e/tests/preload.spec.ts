import { t } from '../support/i18n.ts';
import { cell, createGame, join, nextUntil, person, seat, seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('every screen says in the chat when it has loaded the round’s media, as in SIGame', {
  tag: '@smoke',
}, async ({ browser }) => {
  const { desktopHost } = await seatTable(browser);

  await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
  await desktopHost.page.getByRole('tab', { name: t('chat.tabs.game') }).click();

  for (const who of ['DesktopPlayer', 'PhonePlayer', 'DesktopWatcher']) {
    await expect(desktopHost.page.getByText(t('feed.preloaded', { who, number: 1 }))).toBeVisible();
  }
});

test('a file the network dropped is asked for again, not given up on', async ({ browser }) => {
  const host = await person(browser, 'DesktopHost', 'desktop');
  const player = await person(browser, 'PhonePlayer', 'phone');
  const dropped = new Set<string>();
  // Every file of the player's falls through once, as on a phone walking between two networks.
  await player.context.route(/\/api\/packs\/[^/]+\/media\//, (route) => {
    const url = route.request().url();
    if (dropped.has(url)) return route.continue();
    dropped.add(url);
    return route.abort('internetdisconnected');
  });
  await join(player, await createGame(host, 'E2E'), 'player');
  await expect(seat(host.page, 'PhonePlayer')).toBeVisible();

  await host.page.getByRole('button', { name: t('lobby.start') }).click();
  await nextUntil(host, cell(host.page, 'Content', 100));
  await host.page.getByRole('button', { name: t('chat.title') }).click();
  await host.page.getByRole('tab', { name: t('chat.tabs.game') }).click();

  const loaded = t('feed.preloaded', { who: 'PhonePlayer', number: 1 });
  await expect(host.page.getByText(loaded)).toBeVisible({ timeout: 45_000 });
  expect(dropped.size).toBeGreaterThan(0);
});
