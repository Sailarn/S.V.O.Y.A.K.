import type { OpenQuestion, RightPoint } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { useMediaUrl } from '@/lib/media/mediaSource';
import { packEntryOf } from '@/net/packs';
import { PointPicture } from '@/screens/game/PointPicture';
import type { PointMarker } from '@/screens/game/PointPin';
import { pointPictureOf } from '@/screens/game/pointView';

/** Where a picture-point question's right spot is, for the host alone before anyone taps
 *  (D-106): the picture, small, ringed at the tolerance the taps are judged by — and the
 *  same full-screen on a tap, to see a detailed map up close. */
export function HostPointSpot({
  packId,
  open,
  spot,
}: {
  packId: string;
  open: OpenQuestion;
  spot: RightPoint;
}) {
  const { t } = useTranslation();
  const mediaUrl = useMediaUrl();
  const [zoomed, setZoomed] = useState(false);
  const picture = pointPictureOf(open.prompt);
  if (!picture || !open.point) return null;
  const entry = packEntryOf(picture);
  const url = entry ? mediaUrl(packId, entry) : picture.value;
  const markers: PointMarker[] = [{ x: spot.x, y: spot.y, tone: 'right' }];
  const ring = { ...spot, tolerance: open.point.tolerance };
  return (
    <>
      <button
        type="button"
        aria-label={t('board.point.zoom')}
        title={t('board.point.zoom')}
        className="flex h-48 w-full cursor-zoom-in p-0"
        onClick={() => setZoomed(true)}
      >
        <PointPicture url={url} markers={markers} ring={ring} />
      </button>
      {zoomed ? (
        <div className="fixed inset-0 z-50 flex flex-col gap-3 bg-surface-1 p-3">
          <div className="flex shrink-0 justify-end">
            <IconButton
              icon="x"
              label={t('board.point.close')}
              variant="quiet"
              onClick={() => setZoomed(false)}
            />
          </div>
          <PointPicture url={url} markers={markers} ring={ring} />
        </div>
      ) : null}
    </>
  );
}
