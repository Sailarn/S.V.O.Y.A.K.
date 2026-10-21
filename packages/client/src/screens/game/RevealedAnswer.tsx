import type { OpenQuestion } from '@svoyak/protocol';
import { AnswerScreen } from '@/screens/game/AnswerScreen';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import type { PointMarker } from '@/screens/game/PointPicture';

/** The decided question's answer (D-83), its clips on the shared playback, and — on a
 *  picture-point question — the right spot ringed among every tap (D-106). */
export function RevealedAnswer({
  packId,
  open,
  reveal,
  pausedSince,
  mySeat,
  picture,
  control,
}: {
  packId: string;
  open: OpenQuestion;
  reveal: NonNullable<OpenQuestion['reveal']>;
  pausedSince: number | null;
  mySeat: number | null;
  picture: { url: string; markers: PointMarker[] } | null;
  control?: MediaBarMode & { kind: 'host' };
}) {
  const { race, point } = open;
  return (
    <AnswerScreen
      packId={packId}
      reveal={reveal}
      {...(open.answerPlayback
        ? { follows: { playback: open.answerPlayback, frozenAt: pausedSince } }
        : {})}
      {...(control ? { onControl: control } : {})}
      options={open.options}
      answeredRight={
        mySeat !== null && race?.winnerSeat === mySeat && !open.lockedOut.includes(mySeat)
      }
      {...(picture && reveal.point && point
        ? {
            point: {
              url: picture.url,
              markers: picture.markers,
              ring: { ...reveal.point, tolerance: point.tolerance, ratio: point.ratio },
            },
          }
        : {})}
    />
  );
}
