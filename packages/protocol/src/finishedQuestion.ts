import type { AnswerOption, ContentItem } from '@svoyak/siq';
import { z } from 'zod';
import type { BoardRound } from './boardView.ts';
import type { FeedDetail } from './feed.ts';
import type { PointQuestion } from './points.ts';
import type { RevealedAnswer } from './questionStates.ts';

// A question looked at again once it is over (D-240): from its heading in the feed or any score
// line under it, on the screen of whoever asked, and only then sent to them.

/** A file of one of the pack's own folders, by its name. */
export const PackFileName = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^/\\]+$/);

/** The most lines a module may say it played, and the longest of them. */
export const RECAP_MAX_LINES = 100;
export const RECAP_MAX_CHARS = 500;

/** One thing a module played in its cell: its words, the right answer, and a file of the pack's
 *  `Images/` or `Audio/` that went with it. */
export const RecapLine = z.object({
  text: z.string().max(RECAP_MAX_CHARS),
  answer: z.string().max(RECAP_MAX_CHARS).optional(),
  picture: PackFileName.optional(),
  sound: PackFileName.optional(),
});
export type RecapLine = z.infer<typeof RecapLine>;

/** What a module says was played in its cell, handed in with its result. */
export const ModuleRecap = z.array(RecapLine).max(RECAP_MAX_LINES);

/** A question that is over, whole: what it showed and its answer. */
export interface FinishedQuestion {
  prompt: ContentItem[];
  options?: AnswerOption[];
  point?: PointQuestion;
  reveal: RevealedAnswer;
  /** It was a module's cell: what the module says was played, nothing from an older one. */
  recap?: RecapLine[];
}

/** Anyone in the room asks to look at a question that is over, by its heading in the feed. */
export const OpenFinished = z.object({ t: z.literal('open_finished'), heading: z.string() });

/** The question, to the one who asked; null when it can no longer be looked at. */
export const FinishedOpened = z.object({
  t: z.literal('finished_opened'),
  heading: z.string(),
  question: z.custom<FinishedQuestion>().nullable(),
});

/** Whether the question of a heading is over and may be looked at: played on the board as it
 *  stands now, so not one put back on it, nor one of a game since started over. */
export function isFinished(rounds: BoardRound[], detail: FeedDetail | undefined): boolean {
  if (detail?.kind !== 'question' || !detail.over || !detail.cell) return false;
  const { themeIndex, questionIndex } = detail.cell;
  const cell = rounds[detail.round]?.themes[themeIndex]?.questions[questionIndex];
  return cell?.played === true && cell.opened === true;
}
