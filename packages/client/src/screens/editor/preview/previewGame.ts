import type { GameRules } from '@svoyak/protocol';
import type { GameRecord } from '@svoyak/server/game/record.ts';
import type { Question } from '@svoyak/siq';
import type { PreviewPack } from '@/screens/editor/preview/previewPack';

/** The preview's players, by seat. The first picks the question. The second is given the cat,
 *  wins the auction, and buzzes first - and wrong, so the first gets a try too. */
export const PICKER = 1;
export const RIVAL = 2;
export const PREVIEW_SEATS = [PICKER, RIVAL, 3] as const;

/** A game of one question in this browser: the server's own record of it, and the scores,
 *  which the server keeps on the room. */
export interface PreviewGame extends PreviewPack {
  record: GameRecord;
  scores: Record<number, number>;
  rules: GameRules;
}

/** One move of the made-up players or their host. */
export interface PreviewMove {
  /** How long until it makes itself; null for one that waits for «Next». */
  afterMs: number | null;
  /** Makes it, at this moment on the table's clock. */
  make: (now: number) => void;
}

/** A player's own move: made by itself after a moment, as somebody at the table would. */
export function byPlayer(make: PreviewMove['make']): PreviewMove {
  return { afterMs: 1_800, make };
}

/** The host's move: the author's own, with «Next». */
export function byHost(make: PreviewMove['make']): PreviewMove {
  return { afterMs: null, make };
}

/** Every score as a multiple of the round's highest price: the second player can outbid the
 *  first, and everybody has something to stake. */
const SCORE_MULTIPLES: Record<(typeof PREVIEW_SEATS)[number], number> = { 1: 5, 2: 8, 3: 3 };

/** What a question with no price of its own is counted as here. */
const PLAIN_PRICE = 100;

function dearest(question: Question, prices: number[]): number {
  const largest = Math.max(...prices, question.stake?.minimum ?? 0);
  return largest > 0 ? largest : PLAIN_PRICE;
}

export function startingScores({ pack, question }: PreviewPack): Record<number, number> {
  const prices = pack.rounds.flatMap((round) =>
    round.themes.flatMap((theme) => theme.questions.map(({ price }) => price)),
  );
  const unit = dearest(question, prices);
  return Object.fromEntries(PREVIEW_SEATS.map((seat) => [seat, SCORE_MULTIPLES[seat] * unit]));
}
