import type { OpenQuestion } from '@svoyak/protocol';
import { withModuleFor } from './module.ts';

/** Who is looking: the host, or a seat (null for a watcher). */
export interface Viewer {
  host: boolean;
  seat: number | null;
}

/** Whether this viewer may see what `seat` holds privately — its stake, its typed answer.
 *  The host always may; anyone may once that seat has a verdict, or the question is
 *  decided; a seat may always see its own (D-71). */
function mayView(open: OpenQuestion, viewer: Viewer, seat: number): boolean {
  if (viewer.host || viewer.seat === seat || open.reveal) return true;
  return open.verdicts[seat] !== undefined;
}

function visibleEntries<Value>(
  entries: Record<number, Value>,
  keep: (seat: number) => boolean,
): Record<number, Value> {
  return Object.fromEntries(
    Object.entries(entries).filter(([seat]) => keep(Number(seat))),
  ) as Record<number, Value>;
}

/** The open question as this viewer may see it (D-71): every seat's private stake and
 *  typed answer is reduced to what the viewer is allowed — a stake left out, an answer
 *  kept only as `null` ("sent, not shown") — and the author's note for the host, the
 *  answer as the host reads it (D-97) and the host's silent marks (D-132) go to the host
 *  alone. A question with nothing private is handed back as it is. */
export function privateTo(open: OpenQuestion, viewer: Viewer): OpenQuestion {
  if (open.module && open.module.views !== undefined) {
    return privateTo(withModuleFor(open, viewer), viewer);
  }
  if (!viewer.host && (open.hostNote !== undefined || open.hostAnswer !== undefined)) {
    const { hostNote: _hostNote, hostAnswer: _hostAnswer, ...shared } = open;
    return privateTo(shared, viewer);
  }
  if (!viewer.host && open.allAnswer?.marks) {
    const { marks: _marks, ...allAnswer } = open.allAnswer;
    return privateTo({ ...open, allAnswer }, viewer);
  }
  const hasAnswers = Object.keys(open.answers).length > 0;
  if (!open.stakeAll && !hasAnswers) return open;
  const keep = (seat: number) => mayView(open, viewer, seat);
  const answers = Object.fromEntries(
    Object.entries(open.answers).map(([seat, text]) => [seat, keep(Number(seat)) ? text : null]),
  ) as Record<number, string | null>;
  return {
    ...open,
    answers,
    ...(open.stakeAll
      ? { stakeAll: { ...open.stakeAll, stakes: visibleEntries(open.stakeAll.stakes, keep) } }
      : {}),
  };
}
