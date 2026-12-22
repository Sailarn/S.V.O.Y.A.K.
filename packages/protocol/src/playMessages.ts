import { z } from 'zod';
import { VERDICT_OUTCOMES } from './game.ts';
import { MAX_NUMBER_LENGTH } from './numbers.ts';

/** What a player or the host does in a running game — picks, bids, buzzes, answers,
 *  verdicts — each checked by the server before anything acts on it. */

/** The steps of the host's verdict multiplier (D-139) — a half-answer, the usual case, a
 *  bonus, as a share of what the verdict is worth. */
export const JUDGE_MULTIPLIERS = [0.5, 1, 2] as const;
export type JudgeMultiplier = (typeof JUDGE_MULTIPLIERS)[number];

/** One of the multiplier's steps, with no default: for where giving one is optional. */
export const JudgeMultiplierStep = z
  .number()
  .refine((value) => (JUDGE_MULTIPLIERS as readonly number[]).includes(value));

const JudgeMultiplier = JudgeMultiplierStep.default(1);

export const StartGame = z.object({ t: z.literal('start') });

/** The picker, or the host acting for them, opens a cell on the current round's board. */
export const PickQuestion = z.object({
  t: z.literal('pick'),
  themeIndex: z.number().int().min(0),
  questionIndex: z.number().int().min(0),
});

/** The picker, or the host acting for them, hands a `secret` question to another seat —
 *  `chooseAnswerer(pick)` (`docs/12-question-engine.md`). Starts the answer clock and
 *  puts that seat straight in the judged-answerer spot, the same one a won buzzer race
 *  reaches; there is no race for this kind. */
export const ChooseAnswerer = z.object({
  t: z.literal('choose_answerer'),
  seat: z.number().int(),
});

/** Whoever a `secret` question was handed to, or the host acting for them, names its price
 *  from the range the pack allows (D-58). Refused for anyone else, once already chosen, or
 *  for an amount the range does not allow. */
export const ChoosePrice = z.object({
  t: z.literal('choose_price'),
  amount: z.number().int().min(0),
});

/** Whoever is at the front of a `stake` auction's turn, or the host acting for them, bids
 *  — a raise or an all-in, never a free amount the server has to take on faith (D-52).
 *  Refused out of turn, or for an amount that is not a legal raise. */
export const PlaceBid = z.object({
  t: z.literal('bid'),
  amount: z.number().int().min(0),
});

/** Whoever is at the front of a `stake` auction's turn drops out. Refused out of turn, and
 *  on the picker's own opening turn — "the picker bids first" (D-52) is enforced, not a
 *  suggestion. */
export const PassBid = z.object({ t: z.literal('pass_bid') });

/** A player's own private stake for a `stakeAll` question — never on someone else's
 *  behalf (D-52), the same "always the sender's own seat" rule `buzz` already follows.
 *  Refused for a seat that has already staked, or for more than that seat actually has. */
export const SetStake = z.object({
  t: z.literal('set_stake'),
  amount: z.number().int().min(0),
});

/** The host's explicit "go" — buzzers open for the currently picked question. Nothing
 *  advances by itself (D-30); host-only, and a no-op once already armed. */
export const ArmBuzzers = z.object({ t: z.literal('arm_buzzers') });

/** A player's press. `at` is their own best guess at the server's clock when they pressed
 *  (D-07): the server clamps it, never trusts it outright. */
export const Buzz = z.object({
  t: z.literal('buzz'),
  at: z.number(),
});

/** A seated player passes on the open buzzer question: they do not know it (D-82). */
export const PassQuestion = z.object({
  t: z.literal('pass_question'),
});

/** A player's app going to the background or back to the front (D-195): while it is away the
 *  player isn't in the game, and passes on an open question. */
export const SetPresence = z.object({
  t: z.literal('presence'),
  hidden: z.boolean(),
});

/** The host's verdict on whoever the buzzer race gave the floor to. A right answer closes
 *  the question outright; a wrong one shuts that seat out and reopens the buzzers for
 *  whoever is left, unless nobody is left to try. */
const VerdictOutcome = z.enum(VERDICT_OUTCOMES);

export const JudgeAnswer = z.object({
  t: z.literal('judge'),
  outcome: VerdictOutcome,
  multiplier: JudgeMultiplier,
  /** A wrong answer that also ends the question, answer shown, buzzers never reopened —
   *  for a question whose other answer a wrong guess gives away. */
  close: z.boolean().optional(),
});

/** The host changes a verdict already given (D-87), from the feed line that records it:
 *  right, wrong or pass, at a multiplier. Only that seat's score moves, by the difference;
 *  nothing else in the game is taken back. Host only. */
export const ChangeVerdict = z.object({
  t: z.literal('change_verdict'),
  entryId: z.string().min(1).max(64),
  outcome: VerdictOutcome,
  multiplier: JudgeMultiplier,
});

/** The host changes a seat's points from a module cell, from its line in the feed (D-225):
 *  only that seat's score moves, by the difference. */
export const ChangeModuleScore = z.object({
  t: z.literal('change_module_score'),
  entryId: z.string().min(1).max(64),
  delta: z.number().int().min(-1_000_000).max(1_000_000),
});

/** The host gives a question nobody scored on to a player after all, from its line in the
 *  feed: whoever it was, right or wrong, at a multiplier — a real verdict, scored and
 *  counted like any other, that the feed then shows like any other. Host only. */
export const AwardQuestion = z.object({
  t: z.literal('award'),
  entryId: z.string().min(1).max(64),
  seat: z.number().int().min(1).max(64),
  outcome: z.enum(['right', 'wrong']),
  multiplier: JudgeMultiplier,
});

/** The seat the buzzer race gave the floor to taps straight off the pack's own lettered
 *  choices instead of answering aloud — always that seat's own pick, the same "never
 *  anyone else's seat" rule `buzz` already follows. Judged the instant it arrives, against
 *  the pack's own right answer: the same verdict `judge` reaches by the host's hand. */
export const SelectAnswer = z.object({
  t: z.literal('select_answer'),
  label: z.string().trim().min(1).max(8),
});

/** A player's own typed answer (D-72): everyone's, while an everyone-answers question is
 *  being written; or the seat holding the floor's, instead of answering aloud. May be sent
 *  again, replacing the last, until the answer clock runs out. */
export const SubmitAnswer = z.object({
  t: z.literal('submit_answer'),
  text: z.string().trim().max(200),
});

/** A finalist strikes a theme off the final's board on their own turn — or the host does,
 *  for whoever has it (D-73). */
export const StrikeTheme = z.object({
  t: z.literal('strike_theme'),
  themeIndex: z.number().int().min(0),
});

/** A spot on a picture-point question's picture (D-106), each 0–1 of its width and height:
 *  judged at once when sent by the seat holding the floor; kept, like a typed answer, until
 *  the host checks every spot on an everyone-answers question. */
export const PointAnswer = z.object({
  t: z.literal('point_answer'),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

/** The host judges every spot of an everyone-answers picture-point question at once, by its
 *  tolerance, once the writing is over (D-106). */
export const JudgePoints = z.object({ t: z.literal('judge_points') });

/** A number typed for a number question: the floor's answer, judged at once, or — on an
 *  everyone-answers question — that seat's answer until the host checks them all. */
export const NumberAnswer = z.object({
  t: z.literal('number_answer'),
  text: z.string().max(MAX_NUMBER_LENGTH),
});

/** The host judges every number of an everyone-answers number question at once. */
export const JudgeNumbers = z.object({ t: z.literal('judge_numbers') });

/** The host's verdict on one seat of an everyone-answers question — a silent mark (D-132),
 *  given as soon as writing opens, changeable until the reveal. The question closes and
 *  reveals itself, every verdict landing at once, once every seat has one. */
export const JudgeSeat = z.object({
  t: z.literal('judge_seat'),
  seat: z.number().int(),
  outcome: VerdictOutcome,
  multiplier: JudgeMultiplier,
});

/** The host ends an everyone-answers question's writing before its clock does (D-132). */
export const EndWriting = z.object({ t: z.literal('end_writing') });

/** The host sums up an everyone-answers question (D-132): every mark lands, a seat without
 *  one as wrong, and the answer is revealed. */
export const FinishAnswers = z.object({ t: z.literal('finish_answers') });

/** The host moves on from a decided question, revealed answer and all, back to the board.
 *  Nothing does this by itself (D-30) — refused while the question is still live. */
export const ContinueGame = z.object({ t: z.literal('continue') });

/** The host ends the question outright — nobody answered it, whether because the clock ran
 *  out, everyone who could try already has, or the host simply chooses to move on. Reveals
 *  the answer without crediting anyone; refused once the question is already decided. */
export const GiveUp = z.object({ t: z.literal('give_up') });

/** The host lets everyone go back to the open question's earlier steps (D-194): a question
 *  whose first slide holds what the last one asks about. */
export const OpenLookBack = z.object({ t: z.literal('open_look_back') });

export type PickQuestion = z.infer<typeof PickQuestion>;
export type ChooseAnswerer = z.infer<typeof ChooseAnswerer>;
export type ChoosePrice = z.infer<typeof ChoosePrice>;
export type PlaceBid = z.infer<typeof PlaceBid>;
export type PassBid = z.infer<typeof PassBid>;
export type SetStake = z.infer<typeof SetStake>;
export type ArmBuzzers = z.infer<typeof ArmBuzzers>;
export type Buzz = z.infer<typeof Buzz>;
export type PassQuestion = z.infer<typeof PassQuestion>;
export type SetPresence = z.infer<typeof SetPresence>;
export type JudgeAnswer = z.infer<typeof JudgeAnswer>;
export type SelectAnswer = z.infer<typeof SelectAnswer>;
export type PointAnswer = z.infer<typeof PointAnswer>;
export type JudgePoints = z.infer<typeof JudgePoints>;
export type NumberAnswer = z.infer<typeof NumberAnswer>;
export type JudgeNumbers = z.infer<typeof JudgeNumbers>;
export type SubmitAnswer = z.infer<typeof SubmitAnswer>;
export type StrikeTheme = z.infer<typeof StrikeTheme>;
export type JudgeSeat = z.infer<typeof JudgeSeat>;
export type ChangeVerdict = z.infer<typeof ChangeVerdict>;
export type ChangeModuleScore = z.infer<typeof ChangeModuleScore>;
export type AwardQuestion = z.infer<typeof AwardQuestion>;
export type ContinueGame = z.infer<typeof ContinueGame>;
export type GiveUp = z.infer<typeof GiveUp>;
export type OpenLookBack = z.infer<typeof OpenLookBack>;
export type EndWriting = z.infer<typeof EndWriting>;
export type FinishAnswers = z.infer<typeof FinishAnswers>;
