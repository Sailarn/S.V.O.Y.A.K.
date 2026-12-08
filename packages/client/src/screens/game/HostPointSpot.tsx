import type { OpenQuestion, RightPoint } from '@svoyak/protocol';
import { useMediaUrl } from '@/lib/media/mediaSource';
import { packEntryOf } from '@/net/packs';
import { PointPicture } from '@/screens/game/PointPicture';
import { pointPictureOf } from '@/screens/game/pointView';

/** Where a picture-point question's right spot is, for the host alone before anyone taps
 *  (D-106): the picture, small, ringed at the tolerance the taps are judged by. */
export function HostPointSpot({
  packId,
  open,
  spot,
}: {
  packId: string;
  open: OpenQuestion;
  spot: RightPoint;
}) {
  const mediaUrl = useMediaUrl();
  const picture = pointPictureOf(open.prompt);
  if (!picture || !open.point) return null;
  const entry = packEntryOf(picture);
  const url = entry ? mediaUrl(packId, entry) : picture.value;
  return (
    <div className="flex h-48 w-full">
      <PointPicture
        url={url}
        markers={[{ x: spot.x, y: spot.y, tone: 'right' }]}
        ring={{ ...spot, tolerance: open.point.tolerance }}
      />
    </div>
  );
}
