import type { AwardQuestion, ChangeScore, FeedDetail, VerdictOutcome } from '@svoyak/protocol';
import { parseScore } from '@/screens/game/parseScore';

/** What the host needs to change any score line, or to give points from a question's heading
 *  (D-231): the room's penalty rule, for what a mark is worth, the seats to choose from, and
 *  the changes themselves. Absent for everyone else. */
export interface ScoreChanging {
  penalty: boolean;
  seats: { seat: number; name: string }[];
  onChange: (change: Omit<ChangeScore, 't'>) => void;
  onAward: (award: Omit<AwardQuestion, 't'>) => void;
}

/** A line that moved a score, which the host can change. */
export type ScoreDetail = Extract<FeedDetail, { kind: 'verdict' | 'moduleScore' | 'score' }>;

/** What a line counts as: an answer, or none, and its points. */
export interface Standing {
  outcome: VerdictOutcome | null;
  delta: number;
}

/** A score line's detail, of a feed event's; null for any other. */
export function scoreDetailOf(detail: FeedDetail | undefined): ScoreDetail | null {
  switch (detail?.kind) {
    case 'verdict':
    case 'moduleScore':
    case 'score':
      return detail;
    default:
      return null;
  }
}

export function standingOf(detail: ScoreDetail): Standing {
  if (detail.kind === 'score') return { outcome: null, delta: detail.to - detail.from };
  return { outcome: detail.outcome ?? null, delta: detail.delta };
}

/** The points the host typed, or null for anything that is no whole number. The mark decides
 *  the sign, so nobody has to find a minus on a phone's number pad: right never costs, wrong
 *  never earns, a pass is worth nothing. */
export function pointsTyped(text: string, outcome: VerdictOutcome | null): number | null {
  const points = parseScore(text);
  if (points === null || outcome === null) return points;
  if (outcome === 'pass' || points === 0) return 0;
  return outcome === 'right' ? Math.abs(points) : -Math.abs(points);
}
