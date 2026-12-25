import { type BoardRound, type FeedEntry, isFinished } from '@svoyak/protocol';

/** The headings in the feed whose questions are over and can be looked at again (D-240). */
export function finishedHeadings(feed: FeedEntry[], rounds: BoardRound[]): ReadonlySet<string> {
  return new Set(feed.flatMap(({ id, detail }) => (isFinished(rounds, detail) ? [id] : [])));
}

/** The heading a line of the feed belongs to: itself, or the one it stands under. */
export function headingOf({ id, detail, question }: FeedEntry): string | undefined {
  return detail?.kind === 'question' ? id : question;
}

/** Who scored what under a question's heading. */
export function resultsOf(
  feed: FeedEntry[],
  heading: string,
): { id: string; subject: string; delta: number }[] {
  return feed.flatMap(({ id, question, detail }) =>
    question === heading && (detail?.kind === 'verdict' || detail?.kind === 'moduleScore')
      ? [{ id, subject: detail.subject, delta: detail.delta }]
      : [],
  );
}
