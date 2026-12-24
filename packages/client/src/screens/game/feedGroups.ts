import type { FeedEntry } from '@svoyak/protocol';

/** A line of the chat, and whether it stands under a question's heading. */
export interface PlacedLine {
  entry: FeedEntry;
  nested: boolean;
}

/** The lines in the order they came. */
export function inOrder(lines: FeedEntry[]): PlacedLine[] {
  return lines.map((entry) => ({ entry, nested: false }));
}

/** The lines with each question's own gathered under its heading (D-231), wherever they came;
 *  everything else stays in its order. */
export function byQuestion(lines: FeedEntry[]): PlacedLine[] {
  const headings = new Set(
    lines.flatMap(({ id, detail }) => (detail?.kind === 'question' ? [id] : [])),
  );
  const under = new Map<string, FeedEntry[]>();
  const rest: FeedEntry[] = [];
  for (const entry of lines) {
    if (entry.question && headings.has(entry.question)) {
      under.set(entry.question, [...(under.get(entry.question) ?? []), entry]);
    } else rest.push(entry);
  }
  return rest.flatMap((entry) => [
    { entry, nested: false },
    ...(under.get(entry.id) ?? []).map((line) => ({ entry: line, nested: true })),
  ]);
}

/** Those of the seats with no score line under a question's heading yet. */
export function seatsWithoutLine<Seat extends { seat: number }>(
  seats: Seat[],
  { feed, heading }: { feed: FeedEntry[]; heading: string },
): Seat[] {
  const taken = new Set(
    feed.flatMap(({ question, closed, detail }) =>
      question === heading &&
      !closed &&
      (detail?.kind === 'verdict' || detail?.kind === 'moduleScore')
        ? [detail.seat]
        : [],
    ),
  );
  return seats.filter(({ seat }) => !taken.has(seat));
}
