import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Locator } from '@playwright/test';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { TEST_PACK } from '../support/globalSetup.ts';
import { t } from '../support/i18n.ts';
import { cell, next, nextUntil, type Person, seatTable, toAnswer } from '../support/table.ts';
import { expect, test } from '../support/test.ts';

const VIDEO = 'Video/pattern.mp4';
const SENTENCE =
  'Rotoscoping is an animation and editing technique in which an artist or a program traces the outlines of real footage, one frame after another.';
/** A list as packs write it, with slashes and no spaces: no browser breaks such a line itself. */
const LIST =
  'Judas Priest/SOAD/Rammstein/Slipknot/Metallica/BlackSabbath/Godsmack/Iron Maiden/Van Hallen';
/** What the answer's words shrink to when nothing larger fits. */
const SMALLEST_PX = 12;
const PARAGRAPH = Array.from({ length: 5 }, () => SENTENCE).join(' ');

/** A pack with long right answers: a sentence with a clip in its answer, a paragraph on its own,
 *  and a list with a clip. */
function longAnswersPack(): string {
  const clip = unzipSync(readFileSync(TEST_PACK))[VIDEO];
  if (!clip) throw new Error(`the test pack has no ${VIDEO}`);
  const question = (price: number, right: string, answer: string) =>
    `<question price="${price}"><params><param name="question" type="content"><item>What is rotoscoping?</item></param>${answer}</params><right><answer>${right}</answer></right></question>`;
  const withClip =
    '<param name="answer" type="content"><item type="video" isRef="True">pattern.mp4</item></param>';
  const questions = [
    question(100, SENTENCE, withClip),
    question(200, PARAGRAPH, ''),
    question(300, LIST, withClip),
  ].join('');
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Long answers" version="5"><rounds><round name="Round"><themes><theme name="Terms"><questions>${questions}</questions></theme></themes></round></rounds></package>`;
  const path = join(mkdtempSync(join(tmpdir(), 'svoyak-long-')), 'long.siq');
  writeFileSync(path, zipSync({ 'content.xml': strToU8(xml), [VIDEO]: clip }));
  return path;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

async function boxOf(shown: Locator): Promise<Box> {
  await expect(shown).toBeVisible();
  const box = await shown.boundingBox();
  if (!box) throw new Error('nothing on screen');
  return { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height };
}

/** The answer as the stage shows it, not in the host's own panel beside it. */
const onStage = (who: Person, answer: string) =>
  who.page.locator('p:not(aside p)', { hasText: answer });

/** The room an answer has on `who`'s screen: from under the question's price to over the button
 *  that shows the question again. */
async function stageOf(who: Person): Promise<{ top: number; bottom: number }> {
  const label = await boxOf(who.page.getByText(t('board.reveal'), { exact: true }));
  const button = await boxOf(who.page.getByRole('button', { name: t('board.showQuestion') }));
  return { top: label.bottom, bottom: button.bottom };
}

/** The host plays the question on screen through to its answer, with nobody pressing. */
async function playToAnswer(host: Person, player: Person): Promise<void> {
  await nextUntil(
    host,
    player.page.getByRole('button', { name: t('board.buzz.armed'), exact: true }),
  );
  await toAnswer(host);
}

test('@phone an answer of a sentence leaves its clip room, and a paragraph stays on screen', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser, longAnswersPack());
  await cell(desktopPlayer.page, 'Terms', 100).click();
  await playToAnswer(desktopHost, phonePlayer);

  for (const who of [desktopHost, desktopPlayer, phonePlayer]) {
    const stage = await stageOf(who);
    const words = await boxOf(onStage(who, SENTENCE));
    const clip = await boxOf(who.page.locator('video'));
    expect(clip.bottom - clip.top, `${who.name}: the clip's height`).toBeGreaterThan(150);
    expect(clip.bottom, `${who.name}: the clip's end`).toBeLessThanOrEqual(stage.bottom);
    expect(words.top, `${who.name}: the words' start`).toBeGreaterThanOrEqual(stage.top);
    // Beside the clip on a big screen, above it on a phone, never over it.
    if (who === phonePlayer) expect(words.bottom).toBeLessThanOrEqual(clip.top);
    else expect(words.right).toBeLessThanOrEqual(clip.left);
  }

  await next(desktopHost);
  await cell(desktopPlayer.page, 'Terms', 200).click();
  await playToAnswer(desktopHost, phonePlayer);

  for (const who of [desktopHost, desktopPlayer, phonePlayer]) {
    const stage = await stageOf(who);
    const words = await boxOf(onStage(who, PARAGRAPH));
    expect(words.top, `${who.name}: the paragraph's start`).toBeGreaterThanOrEqual(stage.top);
    expect(words.bottom, `${who.name}: the paragraph's end`).toBeLessThanOrEqual(stage.bottom);
  }
});

test('@phone a long list written with slashes breaks between its names, for the host and on the stage', async ({
  browser,
}) => {
  const { desktopHost, desktopPlayer, phonePlayer } = await seatTable(browser, longAnswersPack());
  await cell(desktopPlayer.page, 'Terms', 300).click();

  const forHost = desktopHost.page.locator('aside p', { hasText: LIST });
  await expect(forHost).toBeVisible();
  const cutOff = await forHost.evaluate((line) => line.scrollWidth - line.clientWidth);
  expect(cutOff, 'what runs off the box beside the stage').toBeLessThanOrEqual(0);

  await playToAnswer(desktopHost, phonePlayer);
  for (const who of [desktopHost, desktopPlayer, phonePlayer]) {
    const words = onStage(who, LIST);
    await expect(words).toBeVisible();
    // As one unbreakable word the list came down to the smallest size and was still cut.
    await expect
      .poll(() => words.evaluate((line) => Number.parseFloat(getComputedStyle(line).fontSize)))
      .toBeGreaterThan(SMALLEST_PX);
  }
});
