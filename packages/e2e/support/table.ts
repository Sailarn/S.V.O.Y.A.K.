import {
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
} from '@playwright/test';
import { TEST_PACK } from './globalSetup.ts';
import { t } from './i18n.ts';

/** New game's pack input, taking `.siq` and `.svo` — the form has another, for a rules file. */
export const PACK_INPUT = 'input[type="file"][accept*=".siq"]';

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

/** Every browser opened for a person since the last test ended. */
const opened: BrowserContext[] = [];

/** Closes every browser opened for a person — after each test (`support/test.ts`). */
export async function closeEveryone(): Promise<void> {
  const contexts = opened.splice(0);
  await Promise.all(contexts.map((context) => context.close().catch(() => undefined)));
}

/** Someone at the table, in a browser of their own: their profile already set, so they go
 *  straight to the menu, in Ukrainian. */
export async function person(
  browser: Browser,
  name: string,
  device: keyof typeof DEVICES,
): Promise<Person> {
  const context = await browser.newContext(DEVICES[device]);
  opened.push(context);
  await context.addInitScript(
    (account) => {
      window.localStorage.setItem('svoyak.account', JSON.stringify(account));
    },
    { name, pic: null, lang: 'uk' },
  );
  const page = await context.newPage();
  return { name, context, page };
}

/** The host makes a game of the test pack (or `pack`), and lands in its room. Hands back
 *  the room's link, for everyone else. */
export async function createGame(
  host: Person,
  name: string,
  pack = TEST_PACK,
  { listed = false }: { listed?: boolean } = {},
): Promise<string> {
  const { page } = host;
  await page.goto('/');
  await page.getByRole('button', { name: t('menu.newGame') }).click();
  await page.locator(PACK_INPUT).setInputFiles(pack);
  await page.getByLabel(t('newGame.name')).fill(name);
  // A new game is private — by link or code only — unless it is put in the list.
  if (listed) {
    await page.getByRole('tab', { name: t('newGame.tabs.access') }).click();
    await page.getByRole('switch', { name: t('newGame.listed') }).check();
  }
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

export interface Table {
  host: Person;
  oksana: Person;
  petro: Person;
  tv: Person;
}

/** A host at a desk, two players on phones and the TV, all in the room and the game started,
 *  presented through to the board with Оксана to pick first. The test pack, or `pack`. */
export async function seatTable(browser: Browser, pack = TEST_PACK): Promise<Table> {
  const host = await person(browser, 'Ведучий', 'desktop');
  const oksana = await person(browser, 'Оксана', 'phone');
  const petro = await person(browser, 'Петро', 'phone');
  const tv = await person(browser, 'Телевізор', 'desktop');

  const link = await createGame(host, 'E2E', pack);
  await join(oksana, link, 'player');
  await join(petro, link, 'player');
  await join(tv, link, 'watcher');
  await expect(seat(host.page, 'Оксана')).toBeVisible();
  await expect(seat(host.page, 'Петро')).toBeVisible();

  await host.page.getByRole('button', { name: t('lobby.start') }).click();
  // Card by card through the show, until the host chooses who picks first (all on 0).
  const oksanaPicksFirst = host.page.getByRole('button', { name: 'Оксана', exact: true });
  await expect(async () => {
    if (await oksanaPicksFirst.isVisible()) return;
    await host.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('still presenting');
  }).toPass({ timeout: 30_000 });
  await oksanaPicksFirst.click();

  return { host, oksana, petro, tv };
}
