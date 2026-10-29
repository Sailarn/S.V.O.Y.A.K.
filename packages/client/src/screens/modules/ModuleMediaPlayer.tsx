import { type ModuleAsset, type ModuleMedia, moduleMediaPosition } from '@svoyak/protocol';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { mediaDeck } from '@/lib/media/browserDeck';
import { sameSound, soundOf } from '@/lib/media/useQuestionMedia';
import { serverNow } from '@/net/connection';
import { useClip } from '@/screens/game/useClip';
import { VolumeControl } from '@/screens/game/VolumeControl';
import { type MediaPreference, useMediaSound } from '@/state/mediaSound';

/** How far this device may drift from the shared point before it is put back. */
const DRIFT_SECONDS = 0.75;
/** How often the media is checked against the shared point. */
const ALIGN_MS = 500;

/** Where the media should be on this device right now, whether it should be running, and
 *  whether it has played to its end. */
function shared(
  media: ModuleMedia,
  element: HTMLMediaElement,
): { at: number; runs: boolean; over: boolean } {
  const at = moduleMediaPosition(media, serverNow(), element.duration);
  const end = media.toMs === null ? element.duration : media.toMs / 1000;
  const over = !media.loop && Number.isFinite(end) && at >= end;
  return { at: over ? end : at, runs: media.pausedAt === null && !over, over };
}

/** Whether a module's media is seen or only heard: a video among its own assets, or a
 *  sound — every pack file it may name is audio. */
export function mediaKind(media: ModuleMedia, assets: ModuleAsset[]): 'audio' | 'video' {
  const { source } = media;
  const asset = 'asset' in source ? assets.find(({ name }) => name === source.asset) : undefined;
  return asset?.type === 'video' ? 'video' : 'audio';
}

/** What a module plays (D-158), on this screen in step with every other: through the app's
 *  media deck, so what the first tap unlocked plays here too (D-67), at this device's media
 *  sound (D-65). A sound has nothing to see; a video covers the module's stage. Neither has
 *  a play bar — the module moves on when it ends (`onEnd`, also when it can't be played) or
 *  when the host skips it — but each device has its own volume, as on any question: touching
 *  it makes the sound this device's own in this game (D-57), so a room that plays sound on
 *  the TV alone can still be heard on a phone; and where the browser refuses to start sound
 *  without a tap, a button asks for one. */
export function ModuleMediaPlayer({
  media,
  url,
  kind,
  onEnd,
}: {
  media: ModuleMedia;
  url: string;
  kind: 'audio' | 'video';
  onEnd?: () => void;
}) {
  const { t } = useTranslation();
  const { sound, choose } = useMediaSound();
  const latest = useRef({ media, onEnd, choose });
  latest.current = { media, onEnd, choose };
  /** The sound last put on the element by the app, to tell it from the viewer's own choice. */
  const applied = useRef<MediaPreference>(sound);
  const [element, setElement] = useState<HTMLMediaElement | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [holder, setHolder] = useState<HTMLDivElement | null>(null);
  const clip = useClip(element);

  useEffect(() => {
    if (kind === 'video' && !holder) return;
    const player = mediaDeck.claim(kind) as HTMLMediaElement;
    setElement(player);
    setBlocked(false);
    let ended = false;
    const reportEnd = () => {
      if (ended) return;
      ended = true;
      latest.current.onEnd?.();
    };
    player.preload = 'auto';
    player.controls = false;
    player.setAttribute('playsinline', '');
    player.className = 'h-full w-full object-contain';
    player.volume = applied.current.volume / 100;
    player.muted = applied.current.muted;
    player.src = url;
    const onVolumeChange = () => {
      const now = soundOf(player);
      if (sameSound(now, applied.current)) return;
      applied.current = now;
      latest.current.choose(now);
    };
    const onPlaying = () => setBlocked(false);
    const start = () =>
      player.play().catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'NotAllowedError') setBlocked(true);
      });
    const align = () => {
      if (player.readyState < HTMLMediaElement.HAVE_METADATA) return;
      const { at, runs, over } = shared(latest.current.media, player);
      if (over) reportEnd();
      else ended = false;
      if (Math.abs(player.currentTime - at) > DRIFT_SECONDS) player.currentTime = at;
      if (runs && player.paused) void start();
      if (!runs && !player.paused) player.pause();
    };
    player.addEventListener('loadedmetadata', align);
    player.addEventListener('error', reportEnd);
    player.addEventListener('volumechange', onVolumeChange);
    player.addEventListener('playing', onPlaying);
    holder?.appendChild(player);
    const every = window.setInterval(align, ALIGN_MS);
    return () => {
      window.clearInterval(every);
      player.removeEventListener('loadedmetadata', align);
      player.removeEventListener('error', reportEnd);
      player.removeEventListener('volumechange', onVolumeChange);
      player.removeEventListener('playing', onPlaying);
      setElement(null);
      mediaDeck.release(player);
    };
  }, [url, kind, holder]);

  // The room's rule or this device's choice changed: the element follows, as the app's own.
  useEffect(() => {
    applied.current = sound;
    if (!element) return;
    element.volume = sound.volume / 100;
    element.muted = sound.muted;
  }, [sound, element]);

  // Inside the tap itself: the gesture is what the browser was waiting for.
  const unblock = () => {
    if (!element) return;
    element.muted = false;
    element.play().then(
      () => setBlocked(false),
      () => undefined,
    );
  };

  const controls = (
    <div className="absolute right-2 bottom-2 z-20 flex items-center gap-1">
      {blocked ? (
        <Button variant="primary" size="sm" icon="volume-2" onClick={unblock}>
          {t('board.media.turnSoundOn')}
        </Button>
      ) : null}
      {element && clip ? (
        <div className="rounded-md border border-line-subtle bg-surface-1">
          <VolumeControl element={element} volume={clip.volume} muted={clip.muted} />
        </div>
      ) : null}
    </div>
  );

  return kind === 'video' ? (
    <>
      <div ref={setHolder} className="absolute inset-0 z-10 overflow-hidden rounded-lg bg-room" />
      {controls}
    </>
  ) : (
    controls
  );
}
