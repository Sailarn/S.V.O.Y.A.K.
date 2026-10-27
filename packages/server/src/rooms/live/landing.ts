import { type VerdictOutcome, verdictDelta } from '@svoyak/protocol';
import type { QuestionKind } from '@svoyak/siq';
import type { GameRecord } from '../game/record.ts';
import { recordVerdict } from '../game/writing.ts';
import type { RoomRecord } from '../room.ts';
import { scoreVerdict } from '../scores.ts';
import { commit } from './session.ts';

/** How a verdict lands, whoever gave it: scored, written in the feed, the table told. */

/** The name of the open question's theme, for the feed's record of the verdict. */
export function openThemeOf(game: GameRecord): string {
  const open = game.open;
  return open ? (game.rounds[game.roundIndex]?.themes[open.themeIndex]?.name ?? '') : '';
}

export interface LandingVerdict {
  seat: number;
  outcome: VerdictOutcome;
  questionKind: QuestionKind;
  delta: number;
  multiplier: number;
  price: number;
  theme: string;
}

/** Scores a verdict and records it in the feed, without telling the table yet. */
function score(room: RoomRecord, verdict: LandingVerdict): void {
  scoreVerdict(room, verdict);
  if (room.game) recordVerdict(room.game, verdict);
}

/** Scores a verdict and records it in the feed — the one way every verdict here lands. */
export function land(room: RoomRecord, verdict: LandingVerdict): void {
  score(room, verdict);
  commit(room);
}

/** Every seat's verdict of an everyone-answers question, landing at once as the question
 *  is summed up (D-132) — the table hears of them together, with the reveal. */
export function landAll(
  room: RoomRecord,
  question: { questionKind: QuestionKind; theme: string },
  verdicts: { seat: number; outcome: VerdictOutcome; multiplier: number; price: number }[],
): void {
  const { questionKind } = question;
  for (const { seat, outcome, multiplier, price } of verdicts) {
    const delta = verdictDelta(room.rules, questionKind, { outcome, price, multiplier });
    score(room, { ...question, seat, outcome, delta, multiplier, price });
  }
  commit(room);
}
