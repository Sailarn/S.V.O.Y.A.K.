import type { OpenQuestion, VerdictOutcome } from '@svoyak/protocol';

/** What a seat's card shows of its answer to the open question (D-72): its verdict and what
 *  it moved, once judged; its typed text, when this viewer may see it; `text: null` for an
 *  answer sent but not yet shown. */
export interface SeatAnswer {
  text?: string | null;
  verdict?: { outcome: VerdictOutcome; delta: number };
}

/** Who holds the floor on the open question — the buzzer's winner, or the seat a cat or an
 *  auction went to — until the verdict; null when nobody does. */
export function answeringSeat(
  open: Pick<OpenQuestion, 'race' | 'reveal' | 'module'> | null | undefined,
): number | null {
  if (!open || open.reveal) return null;
  // In a module cell the module says who answers (D-155).
  if (open.module) return open.module.controls.answering;
  return open.race?.winnerSeat ?? null;
}

export function seatAnswers(
  open: Pick<OpenQuestion, 'answers' | 'verdicts'> | null | undefined,
): Record<number, SeatAnswer> {
  if (!open) return {};
  const shown: Record<number, SeatAnswer> = {};
  for (const [seat, text] of Object.entries(open.answers)) {
    shown[Number(seat)] = { text };
  }
  for (const [seat, verdict] of Object.entries(open.verdicts)) {
    shown[Number(seat)] = { ...shown[Number(seat)], verdict };
  }
  return shown;
}
