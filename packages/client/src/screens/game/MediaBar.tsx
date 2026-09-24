import type { PlaybackAction } from '@svoyak/protocol';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { canSetVolume } from '@/lib/media/volumeSupport';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** Who drives this player (D-88): the host moves the clip for everyone; everyone else
 *  follows it, and in between may play their own copy — back onto the shared clip with ▶
 *  where it runs; a clip looked back at on one's own device is that device's own. */
export type MediaBarMode =
  | { kind: 'host'; onControl: (action: PlaybackAction, position: number) => void }
  | { kind: 'follower'; onPlay: () => void; onDetach: () => void }
  | { kind: 'own' };

interface ClipState {
  time: number;
  duration: number;
  paused: boolean;
  volume: number;
  muted: boolean;
}

function readClip(element: HTMLMediaElement): ClipState {
  return {
    time: element.currentTime,
    duration: Number.isFinite(element.duration) ? element.duration : 0,
    paused: element.paused,
    volume: element.volume,
    muted: element.muted,
  };
}

const CLIP_EVENTS = [
  'timeupdate',
  'durationchange',
  'play',
  'pause',
  'volumechange',
  'loadedmetadata',
] as const;

/** A clip's state, kept up to date from the element's own events. */
function useClip(element: HTMLMediaElement | null): ClipState | null {
  const [clip, setClip] = useState<ClipState | null>(null);
  useEffect(() => {
    if (!element) return;
    const update = () => setClip(readClip(element));
    update();
    for (const event of CLIP_EVENTS) element.addEventListener(event, update);
    return () => {
      for (const event of CLIP_EVENTS) element.removeEventListener(event, update);
    };
  }, [element]);
  return clip;
}

/** What the bar's buttons do for whoever holds it (D-88): the host's move the clip for
 *  everyone; a follower's ▶ goes back onto the shared clip where it runs, and their other
 *  moves play their own copy until the host's next; an own clip is simply played here. */
function barControls(element: HTMLMediaElement, mode: MediaBarMode, time: number) {
  if (mode.kind === 'host') {
    return {
      play: () => mode.onControl('play', time),
      pause: () => mode.onControl('pause', time),
      replay: () => mode.onControl('play', 0),
      seek: (position: number) => mode.onControl('seek', position),
    };
  }
  const goOwnWay = mode.kind === 'follower' ? mode.onDetach : () => undefined;
  const playHere = () => void element.play().catch(() => undefined);
  return {
    play: mode.kind === 'follower' ? mode.onPlay : playHere,
    pause: () => {
      goOwnWay();
      element.pause();
    },
    replay: () => {
      goOwnWay();
      element.currentTime = 0;
      playHere();
    },
    seek: (position: number) => {
      goOwnWay();
      element.currentTime = position;
    },
  };
}

/** This device's own volume, behind its icon (D-88): a tap opens a vertical slider above
 *  it, with mute at its foot — where the browser will not let a page set the volume (iOS),
 *  mute alone. A tap outside, or Escape, closes it. The same on every device. */
function VolumeControl({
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

function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The app's own player under a clip (D-88): play or pause and replay, a strip to drag, the
 *  time, and this device's own volume — a mute toggle where the browser will not let a page
 *  set the volume (iOS). The host's controls move the clip for everyone; anyone else's move
 *  plays their own copy until the host's next, and volume is always each device's own. */
export function MediaBar({
  element,
  mode,
}: {
  element: HTMLMediaElement | null;
  mode: MediaBarMode;
}) {
  const { t } = useTranslation();
  const clip = useClip(element);
  const [dragging, setDragging] = useState<number | null>(null);
  if (!element || !clip) return null;

  const controls = barControls(element, mode, clip.time);
  const commitSeek = () => {
    if (dragging === null) return;
    controls.seek(dragging);
    setDragging(null);
  };
  const shown = dragging ?? clip.time;

  return (
    <div className="relative flex w-full max-w-md items-center gap-1 rounded-md border border-line-subtle bg-surface-1 px-1 py-0.5">
      <IconButton
        icon={clip.paused ? 'play' : 'pause'}
        label={clip.paused ? t('board.media.play') : t('board.media.pause')}
        variant="quiet"
        size="sm"
        onClick={clip.paused ? controls.play : controls.pause}
      />
      <IconButton
        icon="refresh-cw"
        label={t('board.media.replay')}
        variant="quiet"
        size="sm"
        onClick={controls.replay}
      />
      <input
        type="range"
        className="sv-range min-w-12 flex-1"
        min={0}
        max={clip.duration || 1}
        step={0.1}
        value={Math.min(shown, clip.duration || 1)}
        aria-label={t('board.media.position')}
        onChange={(event) => setDragging(Number(event.target.value))}
        onPointerUp={commitSeek}
        onKeyUp={commitSeek}
      />
      <span className="shrink-0 font-mono text-2xs text-fg-muted tabular-nums">
        {clock(shown)} / {clock(clip.duration)}
      </span>
      <VolumeControl element={element} volume={clip.volume} muted={clip.muted} />
    </div>
  );
}
