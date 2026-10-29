import type { CropRect } from '@svoyak/protocol';
import { type RefObject, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { CropFrame, type FrameSize } from '@/screens/mediaEditor/CropFrame';
import { useMediaPlayer } from '@/screens/mediaEditor/playerContext';

const MS_PER_SECOND = 1000;

/** What is being cropped, while the author draws it. */
export interface Cropping {
  rect: CropRect | null;
  onChange: (rect: CropRect | null) => void;
}

/** The file playing, a video at its own shape. While a crop is drawn the frame takes the
 *  pointer, so the player's own controls give way to one play button. */
export function MediaStage({
  media,
  cropping,
  onReady,
}: {
  media: { url: string; video: boolean };
  cropping: Cropping | null;
  onReady: (durationMs: number, size: FrameSize | null) => void;
}) {
  const { t } = useTranslation();
  const { player } = useMediaPlayer();
  const [size, setSize] = useState<FrameSize | null>(null);

  const ready = (element: HTMLMediaElement) => {
    const known =
      element instanceof HTMLVideoElement && element.videoWidth > 0
        ? { width: element.videoWidth, height: element.videoHeight }
        : null;
    setSize(known);
    onReady(Math.round(element.duration * MS_PER_SECOND), known);
  };

  if (!media.video) {
    return (
      // biome-ignore lint/a11y/useMediaCaption: the author's own file, being cut
      <audio
        ref={player as RefObject<HTMLAudioElement | null>}
        src={media.url}
        controls
        className="w-full"
        onLoadedMetadata={(event) => ready(event.currentTarget)}
      />
    );
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="relative w-full"
        style={
          size
            ? {
                aspectRatio: `${size.width} / ${size.height}`,
                width: `min(100%, calc(60vh * ${size.width} / ${size.height}))`,
              }
            : undefined
        }
      >
        {/* biome-ignore lint/a11y/useMediaCaption: the author's own file, being cut */}
        <video
          ref={player as RefObject<HTMLVideoElement | null>}
          src={media.url}
          controls={!cropping}
          className="h-full w-full bg-sunken"
          onLoadedMetadata={(event) => ready(event.currentTarget)}
        />
        {cropping && size ? (
          <CropFrame size={size} rect={cropping.rect} onChange={cropping.onChange} />
        ) : null}
      </div>
      {cropping ? (
        <IconButton
          icon="play"
          label={t('mediaEditor.playRange')}
          onClick={() => {
            const element = player.current;
            if (!element) return;
            if (element.paused) void element.play().catch(() => undefined);
            else element.pause();
          }}
        />
      ) : null}
    </div>
  );
}
