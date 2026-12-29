import { contentSteps, SECRET_KINDS } from '@svoyak/siq';
import type { OpenQuestion, Playback, VerdictOutcome } from './game.ts';
import type { GameRules } from './rules.ts';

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

/** Whether a module cell's module is under way (D-193): its cell played as the question type
 *  the author chose, the module starts once that type's own steps are done — a cat handed
 *  over and priced, an auction won — and runs until its result is settled. */
export function moduleUnderway(open: OpenQuestion): boolean {
  return open.module !== undefined && open.reveal === null && contentOnScreen(open);
}

type Presented = Pick<OpenQuestion, 'prompt' | 'step' | 'options'>;

/** How many steps the question presents (D-93), SIGame's way: its content's own (D-80),
 *  then — for a question with lettered choices — each choice, one at a time. */
export function presentationSteps(open: Pick<OpenQuestion, 'prompt' | 'options'>): number {
  return contentSteps(open.prompt).length + (open.options?.length ?? 0);
}

/** How many of the lettered choices are on screen at the step the question is on: none
 *  while its own content plays, then one more a step. */
export function optionsShown(open: Presented): number {
  const content = contentSteps(open.prompt).length;
  return Math.min(open.options?.length ?? 0, Math.max(0, open.step - content + 1));
}

/** Whether steps of the question are still to come after the one on screen — its content,
 *  or choices still to appear (D-93). */
export function stepsRemain(open: Presented): boolean {
  return open.step < presentationSteps(open) - 1;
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

/** What of an open question its price depends on, beside the board's own. */
export type PricedQuestion = Pick<
  OpenQuestion,
  'kind' | 'stake' | 'secretPrice' | 'options' | 'priceDrops'
>;

/** What the seat holding the floor plays for — the one rule the server scores by and the
 *  host's buttons show: the bid it won a `stake` auction at, the price it chose for a cat
 *  (D-58), double the board's for a no-risk question (D-81), the board's less an equal share
 *  for each choice it has fallen for (D-244), or otherwise the board's own. */
export function answererPrice(open: PricedQuestion, boardPrice: number): number {
  if (open.kind === 'stake' && open.stake?.highBid != null) return open.stake.highBid;
  if (open.kind === 'noRisk') return boardPrice * NO_RISK_FACTOR;
  const { options, priceDrops } = open;
  if (options && priceDrops) {
    return Math.round((boardPrice * (options.length - priceDrops)) / options.length);
  }
  return open.secretPrice?.chosen ?? boardPrice;
}

/** What a verdict moves the answering seat's score by — the one rule the server scores
 *  with and the host's buttons show (D-52, D-81, D-87): right earns the price, pass nothing,
 *  and wrong costs the price only when the room plays with a penalty — never on a no-risk
 *  question, always on an auction or everyone's stakes, whatever the rule says. The host's
 *  multiplier scales it either way, in whole points. */
export function verdictDelta(
  rules: Pick<GameRules, 'penalty'>,
  kind: OpenQuestion['kind'],
  verdict: { outcome: VerdictOutcome; price: number; multiplier: number },
): number {
  if (verdict.outcome === 'pass') return 0;
  const points = Math.round(verdict.price * verdict.multiplier);
  if (verdict.outcome === 'right') return points;
  const forcedPenalty = kind === 'stake' || kind === 'stakeAll';
  const costsOnWrong = forcedPenalty || (rules.penalty && kind !== 'noRisk');
  return costsOnWrong ? -points : 0;
}

/** Where a shared clip stands, in seconds, at `now` on the server's clock (D-88) — held
 *  where a buzzer's winner or the game's pause (`frozenAt`) stopped it, whichever came first. */
export function playbackPosition(playback: Playback, frozenAt: number | null, now: number): number {
  if (!playback.playing) return playback.at;
  const stops = [now, playback.heldSince, frozenAt].filter((time): time is number => time !== null);
  return playback.at + Math.max(0, Math.min(...stops) - playback.anchoredAt) / 1000;
}

/** Whether a shared clip is running right now: playing, not held for an answer, and the
 *  game not paused. */
export function playbackRunning(playback: Playback, paused: boolean): boolean {
  return playback.playing && playback.heldSince === null && !paused;
}
