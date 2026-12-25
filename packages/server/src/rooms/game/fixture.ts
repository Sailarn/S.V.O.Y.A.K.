import { type Pack, type PriceRange, parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { chooseAnswerer } from './handover.ts';
import { pickQuestion, showQuestion } from './pick.ts';
import { type Cell, type GameRecord, startGameRecord } from './record.ts';
import { nextStep, startSteps } from './steps.ts';

/** The sample pack every game test plays, and the room clocks they play it with. */
export const pack = parsePackage(SAMPLE_PACK_XML);
export const ANSWER_SECONDS = 25;
export const THINK_SECONDS = 25;
/** The sample pack with its first theme, «Cinema», and the final's theme played in order
 *  (D-128). */
export const sequentialPack = parsePackage(
  SAMPLE_PACK_XML.replace(
    '<theme name="Cinema">',
    '<theme svoyak:order="sequential" name="Cinema">',
  ).replace('<theme name="History">', '<theme svoyak:order="sequential" name="History">'),
);

/** Plays the open question's content through to its last step, once it is on screen
 *  (D-80) — where arming, writing and judging start from. */
export function toLastStep(game: GameRecord, now = Date.now()): void {
  startSteps(game, now);
  while (nextStep(game, now));
}

/** Picks a cell and moves straight on from its theme and price to the question itself, its
 *  content played through — where everything after a pick starts from (D-77, D-80). */
export function pickShown(
  game: GameRecord,
  source: Pack,
  cell: Cell,
  seats: number[],
  now = Date.now(),
): boolean {
  if (!pickQuestion(game, source, cell, seats, now)) return false;
  // Past the theme and price, and a special question's own card (D-84).
  while (game.open?.announcing) showQuestion(game, now);
  toLastStep(game, now);
  return true;
}

/** The sample pack's stake question, just picked: price 100, bid range 100–1000 by 100. */
export function stakeGame(seats: number[]) {
  const game = startGameRecord(pack, seats);
  pickShown(game, pack, { themeIndex: 1, questionIndex: 0 }, seats);
  return game;
}

/** The sample pack's everyone-stakes question (Music, 200), just picked. */
export function stakeAllGame(seats: number[]) {
  const game = startGameRecord(pack, seats);
  pickShown(game, pack, { themeIndex: 1, questionIndex: 1 }, seats);
  return game;
}

/** The sample pack's secret question (Cinema, 300) sits in a round priced 100–500, and
 *  asks for SIGame's "the round's lowest or highest" price. */
export const SECRET_CELL = { themeIndex: 0, questionIndex: 2 };

/** The sample pack with its secret question's own price range swapped for `price` —
 *  `undefined` for a pack that names no price at all. */
export function packWithSecretPrice(price: PriceRange | undefined): Pack {
  const edited = structuredClone(pack);
  const question = edited.rounds[0]?.themes[0]?.questions[2];
  if (question?.secret) {
    if (price === undefined) delete question.secret.price;
    else question.secret.price = price;
  }
  return edited;
}

/** The secret question, picked and handed from seat 1 to seat 2 — its price still to be
 *  chosen, unless `secretPack` fixes it. */
export function handedSecret(secretPack: Pack = pack) {
  const game = startGameRecord(secretPack, [1, 2]);
  pickShown(game, secretPack, SECRET_CELL, [1, 2]);
  chooseAnswerer(game, 2, 1_000);
  return game;
}
