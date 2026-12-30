import {
  type OpenQuestion,
  type SeatView,
  spotFromAnswer,
  type TappedSpot,
} from '@svoyak/protocol';
import type { ContentItem } from '@svoyak/siq';
import type { PointMarker } from '@/screens/game/PointPin';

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
export function sentSpot(open: OpenQuestion, seat: number | null): TappedSpot | null {
  return seat === null ? null : spotFromAnswer(open.answers[seat]);
}

/** What the picture shows (D-106): every judged tap in its player's colour (before the
 *  reveal the wrong ones only, for whoever answers next) and this seat's own sent spot on an
 *  everyone-answers question. */
export function pointMarkers(
  open: OpenQuestion,
  view: { mySeat: number | null; seats: SeatView[] },
): PointMarker[] {
  const taps = (open.point?.taps ?? []).filter((tap) => open.reveal || !tap.right);
  const tappedBy = (tapper: number): Pick<PointMarker, 'player'> => {
    const player = view.seats.find(({ seat }) => seat === tapper);
    return player ? { player: { name: player.name, color: player.color } } : {};
  };
  const judged: PointMarker[] = taps.map(({ seat, x, y, right }) => ({
    x,
    y,
    tone: right ? 'right' : 'wrong',
    ...tappedBy(seat),
  }));
  if (open.reveal || view.mySeat === null) return judged;
  const mine = sentSpot(open, view.mySeat);
  return mine ? [...judged, { ...mine, tone: 'chosen', ...tappedBy(view.mySeat) }] : judged;
}
