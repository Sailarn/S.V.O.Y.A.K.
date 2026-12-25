import { type FinishedQuestion, isFinished, type RecapLine } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';
import { pointOf } from './game/questionOpening.ts';
import type { GameRecord } from './game/record.ts';
import { revealedAnswerOf } from './game/verdict.ts';
import { questionKey } from './questionLines.ts';
import type { RoomRecord } from './room.ts';

/** What the open cell's module says was played, kept for looking at it later (D-240) — or, with
 *  none, whatever an earlier play of the cell left forgotten. */
export function keepRecap(game: GameRecord, recap: RecapLine[] | undefined): void {
  if (!game.open) return;
  const { [questionKey(game, game.open)]: _earlier, ...others } = game.recaps ?? {};
  game.recaps = recap ? { ...others, [questionKey(game, game.open)]: recap } : others;
}

/** The question of a heading in the feed, once it is over. Null for one still to be played: put
 *  back on the board, or of a game since started over. */
export function finishedQuestion(
  room: RoomRecord,
  pack: Pack,
  heading: string,
): FinishedQuestion | null {
  const { game } = room;
  const detail = room.feed.find((entry) => entry.id === heading)?.detail;
  if (!game || detail?.kind !== 'question' || !detail.cell || !isFinished(game.rounds, detail)) {
    return null;
  }
  const { cell, round } = detail;
  const question = pack.rounds[round]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
  if (!question) return null;

  const { point } = pointOf(question);
  return {
    prompt: question.prompt,
    ...(question.options ? { options: question.options } : {}),
    ...(point ? { point } : {}),
    reveal: revealedAnswerOf(question, point !== undefined),
    ...(question.module
      ? { recap: game.recaps?.[questionKey({ roundIndex: round }, cell)] ?? [] }
      : {}),
  };
}
