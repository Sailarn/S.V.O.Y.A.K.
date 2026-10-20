import { z } from 'zod';

// Appeals, SIGame's way (D-151): a player disputes a verdict once the answer is shown, the
// table votes, the host can be outvoted or end it early. Every message is refused for anyone
// who may not send it right now.

/** `mine` — «Апеляція»: my answer, judged wrong, was right. `against` — «Невірно»: the
 *  answer accepted as right was wrong. */
export const AppealKind = z.enum(['mine', 'against']);
export type AppealKind = z.infer<typeof AppealKind>;

/** How long the table has to vote (SIGame's `TimeSettings.Appellation`). */
export const APPEAL_SECONDS = 30;

/** A seated player appeals a verdict on the question just shown. */
export const Appeal = z.object({ t: z.literal('appeal'), kind: AppealKind });

/** A seated player asked to vote says whether the disputed answer was right. */
export const VoteAppeal = z.object({ t: z.literal('vote_appeal'), right: z.boolean() });

/** The host ends the vote early — the appeal accepted or turned down — when the table has
 *  already agreed out loud. Host only. */
export const SettleAppeal = z.object({ t: z.literal('settle_appeal'), accept: z.boolean() });

/** The host lets a seat appeal, or takes the right away (everybody may, by default). Host
 *  only. */
export const SetAppealRight = z.object({
  t: z.literal('set_appeal_right'),
  seat: z.number().int(),
  allowed: z.boolean(),
});

/** An appeal while its vote runs. */
export interface AppealState {
  kind: AppealKind;
  /** The seat that appealed. */
  by: number;
  /** Whose answer is disputed: the appealer's own for `mine`. */
  about: number;
  /** The disputed answer as given, when it was typed; null when it was said out loud. */
  answer: string | null;
  /** Who is asked to vote — every connected seated player but the two in the dispute. */
  voters: number[];
  /** Each voter's word: was the disputed answer right? */
  votes: Record<number, boolean>;
  /** Votes that are known without asking (SIGame's): the host's, for their own verdict; the
   *  answer's owner's, for their answer; an appealer against it, against. */
  fixed: { right: number; wrong: number };
  /** Server time the vote ends. */
  deadline: number;
}

/** The vote as it stands: the fixed votes and every voter's word, for the answer and against. */
export function appealTally(appeal: AppealState): { right: number; wrong: number } {
  const cast = Object.values(appeal.votes);
  return {
    right: appeal.fixed.right + cast.filter(Boolean).length,
    wrong: appeal.fixed.wrong + cast.filter((vote) => !vote).length,
  };
}

/** Who may appeal right now, worked out by the server for every screen alike. */
export interface Appealable {
  mine: number[];
  against: number[];
}

export type Appeal = z.infer<typeof Appeal>;
export type VoteAppeal = z.infer<typeof VoteAppeal>;
export type SettleAppeal = z.infer<typeof SettleAppeal>;
export type SetAppealRight = z.infer<typeof SetAppealRight>;
