import type { Page } from '@playwright/test';
import { t } from '../support/i18n.ts';
import { seatTable } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const tab = (page: Page, name: 'all' | 'chat' | 'events') =>
  page.getByRole('tab', { name: new RegExp(`^${t(`chat.tabs.${name}`)}`) });

async function openChat(page: Page): Promise<void> {
  await page.getByRole('button', { name: t('chat.title') }).click();
}

async function say(page: Page, text: string): Promise<void> {
  await page.getByPlaceholder(t('chat.placeholder')).fill(text);
  await page.getByRole('button', { name: t('chat.send') }).click();
}

const speaker = (page: Page, name: string, text: string) =>
  page.locator('p', { hasText: text }).getByText(name, { exact: true });

const colorOf = (page: Page, name: string, text: string) =>
  speaker(page, name, text).evaluate((element) => getComputedStyle(element).color);

test('@phone the chat keeps people’s words apart from events, remembers its tab, and each player has a colour', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser);
  const joined = desktopHost.page.getByText(t('feed.joined', { who: 'PhonePlayer' }));
  await openChat(desktopHost.page);
  await openChat(desktopPlayer.page);
  await phonePlayer.page.getByRole('button', { name: t('lobby.panel') }).click();
  await openChat(phonePlayer.page);

  await say(desktopPlayer.page, 'Hello from the desk');
  await say(phonePlayer.page, 'Hello from the phone');
  await expect(speaker(desktopHost.page, 'PhonePlayer', 'Hello from the phone')).toBeVisible();
  const desk = await colorOf(desktopHost.page, 'DesktopPlayer', 'Hello from the desk');
  const phone = await colorOf(desktopHost.page, 'PhonePlayer', 'Hello from the phone');
  expect(desk).not.toBe(phone);

  await tab(desktopHost.page, 'chat').click();
  await expect(joined).toHaveCount(0);

  await tab(desktopHost.page, 'events').click();
  await expect(joined).toBeVisible();
  await expect(desktopHost.page.getByPlaceholder(t('chat.placeholder'))).toHaveCount(0);
  await say(phonePlayer.page, 'Anybody there?');
  await expect(desktopHost.page.getByText('Anybody there?')).toHaveCount(0);
  await expect(tab(desktopHost.page, 'chat')).toHaveText(`${t('chat.tabs.chat')}1`);

  await desktopHost.page.reload();
  await openChat(desktopHost.page);
  await expect(tab(desktopHost.page, 'events')).toHaveAttribute('aria-selected', 'true');
  await tab(desktopHost.page, 'chat').click();
  await expect(speaker(desktopHost.page, 'PhonePlayer', 'Anybody there?')).toBeVisible();
  expect(await colorOf(desktopHost.page, 'PhonePlayer', 'Anybody there?')).toBe(phone);
});

test('the chat follows new lines, unless whoever reads it has scrolled up', async ({ browser }) => {
  const { desktopHost, desktopPlayer } = await seatTable(browser);
  await openChat(desktopHost.page);
  await openChat(desktopPlayer.page);
  for (let line = 1; line <= 30; line += 1) await say(desktopPlayer.page, `Message ${line}.`);

  await expect(desktopHost.page.getByText('Message 30.')).toBeInViewport();

  await desktopHost.page.getByText('Message 30.').hover();
  await desktopHost.page.mouse.wheel(0, -5_000);
  await expect(desktopHost.page.getByText('Message 30.')).not.toBeInViewport();
  await say(desktopPlayer.page, 'One more.');
  await expect(desktopHost.page.getByText('One more.')).toHaveCount(1);
  await expect(desktopHost.page.getByText('One more.')).not.toBeInViewport();
});
