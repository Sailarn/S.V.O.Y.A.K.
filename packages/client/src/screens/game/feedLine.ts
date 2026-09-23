import type { FeedEntry } from '@svoyak/protocol';

/** Which translation a room event reads as, and what goes into it. The entry carries names
 *  and numbers only; the sentence is each reader's own language (D-37). */
export function feedLine(entry: FeedEntry): {
  key: string;
  params: Record<string, string | number>;
} {
  const params: Record<string, string | number> = { who: entry.who };
  const detail = entry.detail;

  if (detail?.kind === 'score') {
    return {
      key: 'feed.scoreChanged',
      params: { ...params, subject: detail.subject, from: detail.from, to: detail.to },
    };
  }
  if (detail?.kind === 'seats') {
    const seats = { ...params, subject: detail.subject, from: detail.from, to: detail.to };
    return detail.other === null
      ? { key: 'feed.seatMoved', params: seats }
      : { key: 'feed.seatsSwapped', params: { ...seats, other: detail.other } };
  }
  return { key: `feed.${entry.event ?? 'joined'}`, params };
}
