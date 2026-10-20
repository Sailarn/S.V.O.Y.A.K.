import { type ModuleMedia, moduleMediaPosition } from '@svoyak/protocol';
import { useEffect, useRef } from 'react';
import { mediaDeck } from '@/lib/media/browserDeck';
import { serverNow } from '@/net/connection';
import { useMediaSound } from '@/state/mediaSound';

/** How far this device may drift from the shared point before it is put back. */
const DRIFT_SECONDS = 0.75;
/** How often the sound is checked against the shared point. */
const ALIGN_MS = 500;

/** Where the media should be on this device right now, and whether it should be sounding. */
function shared(media: ModuleMedia, element: HTMLMediaElement): { at: number; runs: boolean } {
  const at = moduleMediaPosition(media, serverNow(), element.duration);
  const end = media.toMs === null ? element.duration : media.toMs / 1000;
  const over = !media.loop && Number.isFinite(end) && at >= end;
  return { at: over ? end : at, runs: media.pausedAt === null && !over };
}

/** What a module plays (D-158), heard on this screen in step with every other: through the
 *  app's media deck, so a sound the first tap unlocked plays here too (D-67), at this device's
 *  media sound (D-65). Nothing to see — a module draws its own stage. */
export function ModuleMediaPlayer({ media, url }: { media: ModuleMedia; url: string }) {
  const { sound } = useMediaSound();
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const latest = useRef(media);
  latest.current = media;
  const element = useRef<HTMLMediaElement | null>(null);

  useEffect(() => {
    const audio = mediaDeck.claim('audio') as HTMLMediaElement;
    element.current = audio;
    audio.preload = 'auto';
    audio.volume = soundRef.current.volume / 100;
    audio.muted = soundRef.current.muted;
    audio.src = url;
    const align = () => {
      if (audio.readyState < HTMLMediaElement.HAVE_METADATA) return;
      const { at, runs } = shared(latest.current, audio);
      if (Math.abs(audio.currentTime - at) > DRIFT_SECONDS) audio.currentTime = at;
      if (runs && audio.paused) audio.play().catch(() => undefined);
      if (!runs && !audio.paused) audio.pause();
    };
    audio.addEventListener('loadedmetadata', align);
    const every = window.setInterval(align, ALIGN_MS);
    return () => {
      window.clearInterval(every);
      audio.removeEventListener('loadedmetadata', align);
      element.current = null;
      mediaDeck.release(audio);
    };
  }, [url]);

  useEffect(() => {
    const audio = element.current;
    if (!audio) return;
    audio.volume = sound.volume / 100;
    audio.muted = sound.muted;
  }, [sound]);

  return null;
}
