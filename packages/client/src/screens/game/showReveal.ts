/** A card of the show that goes through its entries one at a time (D-74): each entry has an
 *  equal share of the card's time, from its start. */
export interface RevealPace {
  startedAt: number;
  until: number;
  total: number;
}

function beatOf({ startedAt, until, total }: RevealPace): number {
  return (until - startedAt) / Math.max(1, total);
}

/** Which entry is up at `now` — the first before the card starts, the last once it is out
 *  of time, and the last at once for a card with no time to share. */
export function entryAt(pace: RevealPace, now: number): number {
  const last = Math.max(0, pace.total - 1);
  const beat = beatOf(pace);
  if (beat <= 0) return last;
  return Math.min(last, Math.max(0, Math.floor((now - pace.startedAt) / beat)));
}

/** When the next entry comes up, or null while the last one is up. */
export function nextEntryAt(pace: RevealPace, now: number): number | null {
  const current = entryAt(pace, now);
  if (current >= pace.total - 1) return null;
  return pace.startedAt + beatOf(pace) * (current + 1);
}
