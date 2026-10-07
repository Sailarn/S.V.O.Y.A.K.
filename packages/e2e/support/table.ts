import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { TEST_PACK } from './globalSetup.ts';
import { t } from './i18n.ts';

/** How each person holds the game: the host and the TV at a desk, players on phones. */
const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
} as const;

export interface Person {
  name: string;
  context: BrowserContext;
  page: Page;
}

/** Someone at the table, in a browser of their own: their profile already set, so they go
 *  straight to the menu, in Ukrainian. */
export async function person(
  browser: Browser,
  name: string,
  device: keyof typeof DEVICES,
): Promise<Person> {
  const context = await browser.newContext(DEVICES[device]);
  await context.addInitScript(
    (account) => {
      window.localStorage.setItem('svoyak.account', JSON.stringify(account));
    },
    { name, pic: null, lang: 'uk' },
  );
  const page = await context.newPage();
  return { name, context, page };
}

/** The host makes a game of the test pack, and lands in its room. Hands back the room's
 *  link, for everyone else. */
export async function createGame(host: Person, name: string): Promise<string> {
  const { page } = host;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.newGame') }).click();
  await page.locator('input[type="file"]').setInputFiles(TEST_PACK);
  await page.getByLabel(t('newGame.name')).fill(name);
  await page.getByRole('button', { name: t('newGame.create') }).click();
  await page.waitForURL(/\/room\//);
  return page.url();
}

/** Someone opens the room's link and takes a role. */
export async function join(who: Person, link: string, role: 'player' | 'watcher'): Promise<void> {
  await who.page.goto(link);
  await who.page.getByRole('button', { name: t(`join.role.${role}`) }).click();
}

/** The host's «Далі», whichever step of the game it moves on. */
export async function next(host: Person): Promise<void> {
  await host.page.getByRole('button', { name: t('board.next'), exact: true }).click();
}

/** A cell of the board: the row of its theme, then its price. */
export function cell(page: Page, theme: string, price: number): Locator {
  return page
    .getByTitle(theme, { exact: true })
    .locator('xpath=..')
    .getByText(String(price), { exact: true });
}

/** A seat's card in the row of seats, by who sits in it. */
export function seat(page: Page, name: string): Locator {
  return page.locator('.group\\/seat').filter({ hasText: name });
}

/** What a seat's card says the score is. Matched as the whole of an element's text, so the
 *  verdict's «+100» under it is never mistaken for the score. */
export async function expectScore(page: Page, name: string, score: number): Promise<void> {
  await expect(seat(page, name).getByText(String(score), { exact: true })).toBeVisible();
}
