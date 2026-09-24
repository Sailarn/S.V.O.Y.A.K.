import { contentSteps, SECRET_KINDS } from '@svoyak/siq';
import type { OpenQuestion } from './game.ts';
import type { GameRules } from './rooms.ts';

type Flow = Pick<
  OpenQuestion,
  'kind' | 'announcing' | 'race' | 'secretPrice' | 'stake' | 'stakeAll' | 'prompt' | 'step'
>;

/** Whether the question's own content is on the table's screen yet (D-80): not while its
 *  theme and price are announced, a cat is still being handed over or priced, an auction
 *  runs, or everyone is still staking. Its steps start from the moment it is. */
export function contentOnScreen(open: Flow): boolean {
  if (open.announcing) return false;
  if (SECRET_KINDS.includes(open.kind)) {
    return open.race !== null && open.secretPrice?.chosen !== null;
  }
  if (open.stake && open.race === null) return false;
  return !open.stakeAll || open.stakeAll.pending.length === 0;
}

/** Whether steps of the question's content are still to come after the one on screen. */
export function stepsRemain(open: Pick<OpenQuestion, 'prompt' | 'step'>): boolean {
  return open.step < contentSteps(open.prompt).length - 1;
}

/** The two clocks for this question, in seconds: the time to buzz in, and the time to
 *  answer. A question's own `answerDuration` (D-80) replaces the time to buzz in on a race,
 *  and the time to answer where one seat, or everyone, answers straight away — never the
 *  time a buzzer's winner has, which stays the room's, as in SIGame. */
export function questionClocks(
  open: Pick<OpenQuestion, 'kind' | 'answerSeconds'>,
  rules: Pick<GameRules, 'thinkSeconds' | 'answerSeconds'>,
): { thinkSeconds: number; answerSeconds: number; winnerSeconds: number } {
  const own = open.answerSeconds;
  return {
    thinkSeconds: own ?? rules.thinkSeconds,
    answerSeconds: own ?? rules.answerSeconds,
    winnerSeconds: rules.answerSeconds,
  };
}

/** SIGame's factor for a no-risk question (`QuestionForYourselfFactor`, D-81). */
export const NO_RISK_FACTOR = 2;

/** What the seat holding the floor plays for — the one rule the server scores by and the
 *  host's buttons show: the bid it won a `stake` auction at, the price it chose for a cat
 *  (D-58), double the board's for a no-risk question (D-81), or otherwise the board's own. */
export function answererPrice(
  open: Pick<OpenQuestion, 'kind' | 'stake' | 'secretPrice'>,
  boardPrice: number,
): number {
  if (open.kind === 'stake' && open.stake?.highBid != null) return open.stake.highBid;
  if (open.kind === 'noRisk') return boardPrice * NO_RISK_FACTOR;
  return open.secretPrice?.chosen ?? boardPrice;
}
