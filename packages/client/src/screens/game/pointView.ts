import { type OpenQuestion, type PointSpot, spotFromAnswer } from '@svoyak/protocol';
import type { ContentItem } from '@svoyak/siq';
import type { PointMarker } from '@/screens/game/PointPicture';

/** The picture a picture-point question is answered on: its last one (D-106). */
export function pointPictureOf(prompt: ContentItem[]): ContentItem | undefined {
  return prompt.filter((item) => item.kind === 'image').at(-1);
}

/** Whether this seat answers by a spot right now (D-106): holding the floor alone, or
 *  writing on an everyone-answers question — never once it is decided. */
export function answersByPoint(open: OpenQuestion, seat: number): boolean {
  if (!open.point || open.reveal) return false;
  if (open.allAnswer) {
    return open.answerDeadline !== null && open.allAnswer.pending.includes(seat);
  }
  return open.race?.winnerSeat === seat && open.secretPrice?.chosen !== null;
}

/** This seat's spot already sent, on an everyone-answers question. */
export function sentSpot(open: OpenQuestion, seat: number | null): PointSpot | null {
  return seat === null ? null : spotFromAnswer(open.answers[seat]);
}

/** What the picture shows (D-106): every judged tap — once revealed, each with its player;
 *  before that, the wrong ones only, for whoever answers next — and this seat's own sent
 *  spot on an everyone-answers question. */
export function pointMarkers(
  open: OpenQuestion,
  view: { seat: number | null; names: Record<number, string> },
): PointMarker[] {
  const taps = (open.point?.taps ?? []).filter((tap) => open.reveal || !tap.right);
  const judged: PointMarker[] = taps.map((tap) => ({
    x: tap.x,
    y: tap.y,
    tone: tap.right ? 'right' : 'wrong',
    ...(open.reveal ? { label: view.names[tap.seat] ?? '' } : {}),
  }));
  const mine = open.reveal ? null : sentSpot(open, view.seat);
  return mine ? [...judged, { ...mine, tone: 'chosen' }] : judged;
}
