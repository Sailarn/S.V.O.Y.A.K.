import type { OpenQuestion, SeatView } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useMediaUrl } from '@/lib/media/mediaSource';
import { packEntryOf } from '@/net/packs';
import { answersByPoint, pointMarkers, pointPictureOf } from '@/screens/game/pointView';

/** A picture-point question (D-106) on this screen: its picture, whether this seat answers
 *  on it now, the full-screen picker's state, and every spot to mark on it. */
export function usePointPicture(
  open: OpenQuestion,
  here: {
    packId: string;
    mySeat: number | null;
    paused: boolean;
    seats: SeatView[];
  },
) {
  const { packId, mySeat, paused, seats } = here;
  const mediaUrl = useMediaUrl();
  const picture = open.point ? pointPictureOf(open.prompt) : undefined;
  const pictureEntry = picture ? packEntryOf(picture) : undefined;
  const pictureUrl = picture
    ? pictureEntry
      ? mediaUrl(packId, pictureEntry)
      : picture.value
    : null;
  const pointsHere =
    pictureUrl !== null && mySeat !== null && !paused && answersByPoint(open, mySeat);
  const [picking, setPicking] = useState(false);
  // The floor is this seat's: the picture opens full-screen for it, at once.
  useEffect(() => {
    if (pointsHere) setPicking(true);
  }, [pointsHere]);
  const markers = pointMarkers(open, { mySeat, seats });
  const me = seats.find(({ seat }) => seat === mySeat);
  return { pictureUrl, pointsHere, picking, setPicking, markers, me };
}
