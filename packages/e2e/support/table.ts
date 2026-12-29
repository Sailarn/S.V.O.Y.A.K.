import {
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
} from '@playwright/test';
import { TEST_PACK } from './globalSetup.ts';
import { t } from './i18n.ts';
import { withoutBlurInWebKit } from './noBlur.ts';

/** New game's pack input, taking `.siq` and `.svo` — the form has another, for a rules file. */
export const PACK_INPUT = 'input[type="file"][accept*=".siq"]';

/** The two layouts a person can hold the game in. */
export const DEVICES = {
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
 *  straight to the menu, in English. */
export async function person(
  browser: Browser,
  name: string,
  device: keyof typeof DEVICES,
): Promise<Person> {
  const context = await browser.newContext(DEVICES[device]);
  await withoutBlurInWebKit(context);
  opened.push(context);
  await signIn(context, name);
  const page = await context.newPage();
  return { name, context, page };
}

/** Sets a profile on a browser before its first page opens, so it goes straight to the menu,
 *  in English. */
export async function signIn(context: BrowserContext, name: string): Promise<void> {
  await context.addInitScript(
    (account) => {
      window.localStorage.setItem('svoyak.account', JSON.stringify(account));
    },
    { name, pic: null, lang: 'en' },
  );
}

/** What a new game is given beside its name and pack. */
export interface GameOptions {
  listed?: boolean;
  /** A switch of the Rules tab to turn on, by its name. */
  rule?: string;
  /** How long a false start locks the button; the default when left out. */
  falseStartSeconds?: number;
}

/** The host makes a game of the test pack (or `pack`), and lands in its room. Hands back
 *  the room's link, for everyone else. */
export async function createGame(
  host: Person,
  name: string,
  pack = TEST_PACK,
  { listed = false, rule, falseStartSeconds }: GameOptions = {},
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
  if (rule) {
    await page.getByRole('tab', { name: t('newGame.tabs.rules') }).click();
    await page.getByRole('switch', { name: rule }).check();
  }
  if (falseStartSeconds) {
    await page.getByRole('tab', { name: t('newGame.tabs.time') }).click();
    await page
      .getByRole('slider', { name: t('newGame.falseStartSeconds') })
      .fill(String(falseStartSeconds));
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

/** The host's «Next», whichever step of the game it moves on. */
export async function next(host: Person): Promise<void> {
  await host.page.getByRole('button', { name: t('board.next'), exact: true }).click();
}

/** Long enough for a button that is held (a second), with room for a slow machine. */
const HELD_MS = 1_300;

/** Presses a held button for as long as it asks. */
export async function hold(button: Locator): Promise<void> {
  await button.click({ delay: HELD_MS });
}

/** The host ends the question on screen: «Next», held while somebody may still answer. */
export async function toAnswer(host: Person): Promise<void> {
  await hold(host.page.getByRole('button', { name: t('board.next'), exact: true }));
}

/** The host types a seat's score over with the host's tools, the reason after the number. */
export async function typeScore(
  host: Person,
  change: { name: string; score: number; reason?: string },
): Promise<void> {
  const { page } = host;
  await page.getByRole('button', { name: t('tools.short') }).click();
  await page.getByRole('button', { name: new RegExp(t('tools.items.scores.title')) }).click();
  const score = page.getByLabel(t('tools.scores.field', { name: change.name }));
  await expect(async () => {
    if (await score.isVisible()) return;
    await page.keyboard.press('Escape');
    throw new Error('the tools are still open');
  }).toPass({ timeout: 5_000 });
  await score.fill(String(change.score));
  await score.press('Enter');
  if (change.reason) await page.getByLabel(t('tools.scores.reason')).fill(change.reason);
  await page.getByRole('button', { name: t('tools.board.done'), exact: true }).click();
}

/**
 * The host's two presses that open a picked question: «Next» shows it, then «Next» opens the
 * buzzers. Each is a different button, so the second waits until the host's own screen shows
 * the question; pressed sooner, it lands on the first button again and is dropped, and the
 * buzzers never open. The question must not be on screen before, or the wait proves nothing.
 */
export async function openBuzzers(host: Person, question: string): Promise<void> {
  const shown = host.page.getByText(question, { exact: false }).first();
  await expect(shown).toBeHidden();
  await next(host);
  await expect(shown).toBeVisible();
  await next(host);
}

/** A cell of the board: the row of its theme, then its price. */
export function cell(page: Page, theme: string, price: number): Locator {
  return page
    .getByTitle(theme, { exact: true })
    .locator('xpath=..')
    .getByText(String(price), { exact: true });
}

/** The minus sign the judging pad and the verdicts in the feed draw: a true minus, not a hyphen. */
export const MINUS = '\u2212';

/** The host's verdict button, «Right +100» or «Wrong −100», for a question worth `price`. */
export function verdictButton(page: Page, verdict: 'accept' | 'reject', price: number): Locator {
  const points = verdict === 'accept' ? `+${price}` : `${MINUS}${price}`;
  return page.getByRole('button', {
    name: `${t(`board.judge.${verdict}`)} ${points}`,
    exact: true,
  });
}

/** A seat's card in the row of seats, by who sits in it. */
export function seat(page: Page, name: string): Locator {
  return page.locator('.group\\/seat').filter({ hasText: name });
}

/** What a seat's card says the score is. Matched as the whole of an element's text, so the
 *  verdict's «+100» under it is never mistaken for the score. */
/** A seat card's score, a negative one with the true minus: the regression check for the
 *  seat cards once printing a hyphen where every verdict printed a minus. A verdict of the same
 *  size reads the same under it, and the score comes first on the card. */
export async function expectScore(page: Page, name: string, score: number): Promise<void> {
  const printed = score < 0 ? `${MINUS}${Math.abs(score)}` : String(score);
  await expect(seat(page, name).getByText(printed, { exact: true }).first()).toBeVisible();
}

export interface Table {
  desktopHost: Person;
  desktopPlayer: Person;
  phonePlayer: Person;
  desktopWatcher: Person;
}

/** A host, a player and a watcher at desks and a player on a phone, all in the room and the game
 *  started, presented through to the board with DesktopPlayer to pick first. The test pack, or
 *  `pack`. */
export async function seatTable(
  browser: Browser,
  pack = TEST_PACK,
  options: GameOptions = {},
): Promise<Table> {
  const desktopHost = await person(browser, 'DesktopHost', 'desktop');
  const desktopPlayer = await person(browser, 'DesktopPlayer', 'desktop');
  const phonePlayer = await person(browser, 'PhonePlayer', 'phone');
  const desktopWatcher = await person(browser, 'DesktopWatcher', 'desktop');

  const link = await createGame(desktopHost, 'E2E', pack, options);
  await join(desktopPlayer, link, 'player');
  await join(phonePlayer, link, 'player');
  await join(desktopWatcher, link, 'watcher');
  await expect(seat(desktopHost.page, 'DesktopPlayer')).toBeVisible();
  await expect(seat(desktopHost.page, 'PhonePlayer')).toBeVisible();

  await startGame(desktopHost, 'DesktopPlayer');

  return { desktopHost, desktopPlayer, phonePlayer, desktopWatcher };
}

/** The host starts the game and steps card by card through the show, until they choose who
 *  picks first (all on 0): `firstPicker`. */
export async function startGame(host: Person, firstPicker: string): Promise<void> {
  await host.page.getByRole('button', { name: t('lobby.start') }).click();
  const picksFirst = host.page.getByRole('button', { name: firstPicker, exact: true });
  await expect(async () => {
    if (await picksFirst.isVisible()) return;
    await host.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('still presenting');
  }).toPass({ timeout: 30_000 });
  await picksFirst.click();
}

/** The host presses «Next», card by card, until `shown` is on screen: through a question's
 *  kind card, its announcement and its text, however many of them it has. */
export async function nextUntil(host: Person, shown: Locator): Promise<void> {
  await expect(async () => {
    if (await shown.isVisible()) return;
    await host.page
      .getByRole('button', { name: t('board.next'), exact: true })
      .click({ timeout: 1_000 });
    throw new Error('not there yet');
  }).toPass({ timeout: 30_000 });
}

/** The host jumps to round `number`, `name`, with the host's tools. */
export async function goToRound(host: Person, number: number, name: string): Promise<void> {
  await host.page.getByRole('button', { name: t('tools.short') }).click();
  await host.page.getByRole('button', { name: new RegExp(t('tools.items.round.title')) }).click();
  await host.page
    .getByRole('button', { name: new RegExp(t('tools.rounds.round', { number, name })) })
    .click();
  await host.page.getByRole('button', { name: t('tools.rounds.go'), exact: true }).click();
  await host.page.keyboard.press('Escape');
}
