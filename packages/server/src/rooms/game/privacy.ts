import type { OpenQuestion } from '@svoyak/protocol';

/** Who is looking: the host, or a seat (null for a watcher). */
export interface Viewer {
  host: boolean;
  seat: number | null;
}

/** Whether this viewer may see what `seat` holds privately — its stake, its typed answer.
 *  The host always may; anyone may once that seat has been judged, or the question is
 *  decided; a seat may always see its own (D-71). */
function mayView(open: OpenQuestion, viewer: Viewer, seat: number): boolean {
  if (viewer.host || viewer.seat === seat || open.reveal) return true;
  return open.allAnswer !== undefined && !open.allAnswer.pending.includes(seat);
}

function visibleEntries<Value>(
  entries: Record<number, Value>,
  keep: (seat: number) => boolean,
): Record<number, Value> {
  return Object.fromEntries(
    Object.entries(entries).filter(([seat]) => keep(Number(seat))),
  ) as Record<number, Value>;
}

/** The open question as this viewer may see it (D-71): everybody's private stakes are
 *  reduced to what the viewer is allowed. A question with nothing private is handed back
 *  as it is. */
export function privateTo(open: OpenQuestion, viewer: Viewer): OpenQuestion {
  if (!open.stakeAll) return open;
  const keep = (seat: number) => mayView(open, viewer, seat);
  return {
    ...open,
    stakeAll: { ...open.stakeAll, stakes: visibleEntries(open.stakeAll.stakes, keep) },
  };
}
