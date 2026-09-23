import { useEffect, useState } from 'react';
import Cropper from 'react-easy-crop';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/components/feedback/Dialog';
import { Slider } from '@/components/forms/Slider';
import type { Area } from '@/lib/picture';

const ZOOM = { min: 1, max: 3, step: 0.05 } as const;

/** Chooses which part of a photo becomes the profile picture: the photo under a round mask,
 *  dragged to place it and zoomed with a pinch, the wheel or the slider. «Use» hands back
 *  the chosen square in the photo's own pixels; cancelling keeps the old picture. */
export function PhotoCropper({
  photo,
  onUse,
  onCancel,
}: {
  photo: Blob;
  onUse: (area: Area) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  // Made and let go by the same effect, so a remount (React's development check runs every
  // effect twice) gets a fresh address instead of one already let go.
  const [source, setSource] = useState<string | null>(null);
  useEffect(() => {
    const address = URL.createObjectURL(photo);
    setSource(address);
    return () => URL.revokeObjectURL(address);
  }, [photo]);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(ZOOM.min);
  const [area, setArea] = useState<Area | null>(null);

  return (
    <Dialog
      title={t('profile.crop.title')}
      confirmLabel={t('profile.crop.use')}
      cancelLabel={t('profile.crop.cancel')}
      onConfirm={() => {
        if (area) onUse(area);
      }}
      onCancel={onCancel}
    >
      <div className="relative h-72 w-full overflow-hidden rounded-md bg-sunken phone:h-64">
        {source ? (
          <Cropper
            image={source}
            crop={crop}
            zoom={zoom}
            minZoom={ZOOM.min}
            maxZoom={ZOOM.max}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
          />
        ) : null}
      </div>
      <Slider
        value={Math.round(zoom * 100)}
        min={ZOOM.min * 100}
        max={ZOOM.max * 100}
        step={ZOOM.step * 100}
        suffix="%"
        aria-label={t('profile.crop.zoom')}
        onChange={(event) => setZoom(Number(event.target.value) / 100)}
      />
    </Dialog>
  );
}
