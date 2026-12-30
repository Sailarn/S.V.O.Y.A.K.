import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FullScreenView } from '@/components/feedback/FullScreenView';
import type { PointRing } from '@/screens/game/PointMarks';
import { PointPicture } from '@/screens/game/PointPicture';
import type { PointMarker } from '@/screens/game/PointPin';

/** A picture-point question's answer (D-106): the picture with the right spot ringed and
 *  every tap on it, which a tap opens full screen, markers and all — a map is read up close. */
export function RevealedPoint({
  url,
  markers,
  ring,
}: {
  url: string;
  markers: PointMarker[];
  ring: PointRing;
}) {
  const { t } = useTranslation();
  const [zoomed, setZoomed] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={t('board.point.fullScreen')}
        onClick={() => setZoomed(true)}
        className="flex min-h-0 w-full flex-1 cursor-zoom-in flex-col"
      >
        <PointPicture url={url} markers={markers} ring={ring} />
      </button>
      {zoomed ? (
        <FullScreenView label={t('board.point.fullScreen')} onClose={() => setZoomed(false)}>
          <div className="flex h-full w-full flex-col">
            <PointPicture url={url} markers={markers} ring={ring} />
          </div>
        </FullScreenView>
      ) : null}
    </>
  );
}
