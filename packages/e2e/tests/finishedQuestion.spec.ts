import type { Page } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { cell, next, nextUntil, seatTable, typeScore, verdictButton } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const openQuestion = (page: Page) =>
  page.getByRole('button', { name: t('finished.open'), exact: true });

test('@phone a question that is over opens again from the chat, on that screen alone', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer, desktopWatcher } = await seatTable(browser);
  await cell(desktopPlayer.page, 'Content', 100).click();
  const buzz = phonePlayer.page.getByRole('button', { name: t('board.buzz.armed'), exact: true });
  await nextUntil(desktopHost, buzz);
  await desktopWatcher.page.getByRole('button', { name: t('chat.title') }).click();
  await expect(openQuestion(desktopWatcher.page)).toHaveCount(0);
  await buzz.click();
  await verdictButton(desktopHost.page, 'accept', 100).click();
  await next(desktopHost);
  await expect(cell(desktopWatcher.page, 'Content', 200)).toBeVisible();

  await openQuestion(desktopWatcher.page).click();
  const look = desktopWatcher.page.getByRole('dialog', { name: 'Content · 100' });
  await expect(look.getByText('What is 2 + 2?', { exact: false })).toBeVisible();
  await expect(look.getByText('+100')).toBeVisible();
  await look.getByRole('button', { name: t('board.showAnswer') }).click();
  await expect(look.getByText('4', { exact: true })).toBeVisible();
  await expect(desktopHost.page.getByRole('dialog')).toHaveCount(0);

  await phonePlayer.page.getByRole('button', { name: t('lobby.panel') }).click();
  await phonePlayer.page.getByRole('button', { name: t('chat.title') }).click();
  await phonePlayer.page
    .getByRole('button', { name: t('feed.info.open') })
    .last()
    .click();
  await openQuestion(phonePlayer.page).last().click();
  const phoneLook = phonePlayer.page.getByRole('dialog', { name: 'Content · 100' });
  await expect(phoneLook.getByText('What is 2 + 2?', { exact: false })).toBeVisible();

  // The next question closes it everywhere, and a phone is back at its buzzer.
  await cell(desktopHost.page, 'Content', 200).click();
  await expect(phoneLook).toHaveCount(0);
  await expect(look).toHaveCount(0);
  await nextUntil(desktopHost, buzz);
  await buzz.click();
  await expect(verdictButton(desktopHost.page, 'accept', 200)).toBeVisible();
});

test('a reason typed after the number is on its line, and behind its «i»', async ({ browser }) => {
  const { desktopHost } = await seatTable(browser);
  await desktopHost.page.getByRole('button', { name: t('chat.title') }).click();

  await typeScore(desktopHost, { name: 'PhonePlayer', score: 250, reason: 'A bonus' });

  const line = t('feed.scoreChangedBecause', {
    who: 'DesktopHost',
    subject: 'PhonePlayer',
    from: 0,
    to: 250,
    reason: 'A bonus',
  });
  await expect(desktopHost.page.getByText(line)).toBeVisible();
  await desktopHost.page.getByRole('button', { name: t('feed.info.open') }).click();
  await expect(
    desktopHost.page.getByRole('dialog').getByText('A bonus', { exact: true }),
  ).toBeVisible();
});
