import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { canSetVolume } from '@/lib/media/volumeSupport';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** This device's own volume, behind its icon (D-88): a tap opens a vertical slider above
 *  it, with mute at its foot — where the browser will not let a page set the volume (iOS),
 *  mute alone. A tap outside, or Escape, closes it. The same on every device. */
export function VolumeControl({
  element,
  volume,
  muted,
}: {
  element: HTMLMediaElement;
  volume: number;
  muted: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useCloseOnOutsidePress<HTMLDivElement>(open, close);
  useEscapeKey(close);
  const silent = muted || volume === 0;
  const toggleMute = () => {
    element.muted = !element.muted;
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <IconButton
        icon={silent ? 'volume-x' : 'volume-2'}
        label={t('board.media.volume')}
        variant="quiet"
        size="sm"
        aria-expanded={open}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      />
      {open ? (
        <div className="absolute right-0 bottom-full z-20 mb-1 flex w-10 flex-col items-center gap-2 rounded-md border border-line bg-surface-2 py-2 shadow-2">
          {canSetVolume() ? (
            // A horizontal range turned upright: every browser draws one of those.
            <div className="flex h-28 w-10 items-center justify-center">
              <input
                type="range"
                className="sv-range w-28 -rotate-90"
                min={0}
                max={100}
                step={5}
                value={silent ? 0 : Math.round(volume * 100)}
                aria-label={t('board.media.volume')}
                onChange={(event) => {
                  const level = Number(event.target.value);
                  element.volume = level / 100;
                  element.muted = level === 0;
                }}
              />
            </div>
          ) : null}
          <IconButton
            icon={silent ? 'volume-x' : 'volume-2'}
            label={muted ? t('board.media.unmute') : t('board.media.mute')}
            variant="quiet"
            size="sm"
            onClick={toggleMute}
          />
        </div>
      ) : null}
    </div>
  );
}
