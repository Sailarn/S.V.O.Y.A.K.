import { t } from '../support/i18n.ts';
import { seatTable } from '../support/table.ts';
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
