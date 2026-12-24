import { t } from '../support/i18n.ts';
import { changeLine } from '../support/scoreLines.ts';
import { cell, expectScore, nextUntil, seatTable, verdictButton } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

test('@phone an answer’s line is changed to wrong, to a pass, to another number, and back', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  await cell(desktopPlayer.page, 'Content', 100).click();
  const buzz = phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true });
  await nextUntil(desktopHost, buzz);
  await buzz.click();
  await verdictButton(desktopHost.page, 'accept', 100).click();
  await expectScore(desktopWatcher.page, 'PhonePlayer', 100);
  await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();

  await changeLine(desktopHost.page, 'reject');
  await expectScore(desktopWatcher.page, 'PhonePlayer', -100);
  await changeLine(desktopHost.page, 'pass');
  await expectScore(desktopWatcher.page, 'PhonePlayer', 0);
  await changeLine(desktopHost.page, 'reject', 30);
  await expectScore(desktopWatcher.page, 'PhonePlayer', -30);
  await changeLine(desktopHost.page, 'accept');
  await expectScore(desktopWatcher.page, 'PhonePlayer', 100);
});

test('Events gathers a question’s lines under its heading, late ones too', async ({ browser }) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  await cell(desktopPlayer.page, 'Content', 100).click();
  const buzz = phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true });
  await nextUntil(desktopHost, buzz);
  await buzz.click();
  await verdictButton(desktopHost.page, 'accept', 100).click();
  await desktopHost.page.getByRole('button', { name: t('hostPause.pause'), exact: true }).click();
  await desktopHost.page.getByRole('button', { name: t('hostPause.resume'), exact: true }).click();

  await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();
  await desktopHost.page.getByRole('tab', { name: t('chat.tabs.events') }).click();
  await desktopHost.page.getByRole('button', { name: t('feed.award.open') }).click();
  const card = desktopHost.page.getByRole('dialog');
  await card.getByRole('button', { name: 'DesktopPlayer', exact: true }).click();
  await card.getByLabel(t('feed.info.changePoints')).fill('40');
  await card.getByRole('button', { name: t('feed.award.apply') }).click();

  await expectScore(desktopWatcher.page, 'DesktopPlayer', 40);
  const heading = t('feed.question', { theme: 'Content', price: 100 });
  const events = await desktopHost.page.locator('p').allTextContents();
  const from = events.indexOf(heading);
  expect(events.slice(from, from + 4)).toEqual([
    heading,
    t('feed.verdict', { subject: 'PhonePlayer', change: '+100' }),
    t('feed.verdict', { subject: 'DesktopPlayer', change: '+40' }),
    t('feed.paused', { who: 'DesktopHost' }),
  ]);
});
