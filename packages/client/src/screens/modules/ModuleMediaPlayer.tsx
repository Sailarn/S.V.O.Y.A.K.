import { type ModuleAsset, type ModuleMedia, moduleMediaPosition } from '@svoyak/protocol';
import { useEffect, useRef, useState } from 'react';
import { mediaDeck } from '@/lib/media/browserDeck';
import { serverNow } from '@/net/connection';
import { useMediaSound } from '@/state/mediaSound';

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
 *  sound (D-65). A sound has nothing to see; a video covers the module's stage, with no
 *  controls of its own — the module moves on when it ends (`onEnd`, also when it can't be
 *  played) or when the host skips it. */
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
  const { sound } = useMediaSound();
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const latest = useRef({ media, onEnd });
  latest.current = { media, onEnd };
  const element = useRef<HTMLMediaElement | null>(null);
  const [holder, setHolder] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (kind === 'video' && !holder) return;
    const player = mediaDeck.claim(kind) as HTMLMediaElement;
    element.current = player;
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
    player.volume = soundRef.current.volume / 100;
    player.muted = soundRef.current.muted;
    player.src = url;
    const align = () => {
      if (player.readyState < HTMLMediaElement.HAVE_METADATA) return;
      const { at, runs, over } = shared(latest.current.media, player);
      if (over) reportEnd();
      else ended = false;
      if (Math.abs(player.currentTime - at) > DRIFT_SECONDS) player.currentTime = at;
      if (runs && player.paused) player.play().catch(() => undefined);
      if (!runs && !player.paused) player.pause();
    };
    player.addEventListener('loadedmetadata', align);
    player.addEventListener('error', reportEnd);
    holder?.appendChild(player);
    const every = window.setInterval(align, ALIGN_MS);
    return () => {
      window.clearInterval(every);
      player.removeEventListener('loadedmetadata', align);
      player.removeEventListener('error', reportEnd);
      element.current = null;
      mediaDeck.release(player);
    };
  }, [url, kind, holder]);

  useEffect(() => {
    const player = element.current;
    if (!player) return;
    player.volume = sound.volume / 100;
    player.muted = sound.muted;
  }, [sound]);

  return kind === 'video' ? (
    <div ref={setHolder} className="absolute inset-0 z-10 overflow-hidden rounded-lg bg-room" />
  ) : null;
}
