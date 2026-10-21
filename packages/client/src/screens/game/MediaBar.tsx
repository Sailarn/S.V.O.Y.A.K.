import type { PlaybackAction } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { useClip } from '@/screens/game/useClip';
import { VolumeControl } from '@/screens/game/VolumeControl';

/** Who drives this player (D-88): the host moves the clip for everyone; everyone else
 *  follows it, and in between may play their own copy — back onto the shared clip with ▶
 *  where it runs; a clip looked back at on one's own device is that device's own. */
export type MediaBarMode =
  | { kind: 'host'; onControl: (action: PlaybackAction, position: number) => void }
  | { kind: 'follower'; onPlay: () => void; onDetach: () => void }
  | { kind: 'own' };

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
