import { parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { pickQuestion } from './pick.ts';
import { startGameRecord } from './record.ts';

/** The sample pack every game test plays, and the room clocks they play it with. */
export const pack = parsePackage(SAMPLE_PACK_XML);
export const ANSWER_SECONDS = 25;
export const THINK_SECONDS = 25;

/** The sample pack's stake question, just picked: price 100, bid range 100–1000 by 100. */
export function stakeGame(seats: number[]) {
  const game = startGameRecord(pack, seats);
  pickQuestion(game, pack, { themeIndex: 1, questionIndex: 0 }, seats);
  return game;
}
