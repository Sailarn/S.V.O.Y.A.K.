import type { ModuleCue } from '@svoyak/protocol';
import { useEffect, useRef } from 'react';
import { mediaDeck } from '@/lib/media/browserDeck';
import { serverNow } from '@/net/connection';
import { useMediaSound } from '@/state/mediaSound';

/** How old a cue may be and still sound: a screen that joins or reloads after it stays quiet. */
const FRESH_MS = 2000;

/** A module's short sound (`media.cue`), once, over whatever the module plays: through the
 *  app's media deck, so what the first tap unlocked plays it, at this device's media sound
 *  (D-65). Nothing to see; the next cue cuts the last one short. */
export function ModuleCuePlayer({ cue, url }: { cue: ModuleCue; url: string }) {
  const { sound } = useMediaSound();
  const latest = useRef(sound);
  latest.current = sound;

  useEffect(() => {
    if (serverNow() - cue.at > FRESH_MS) return;
    const player = mediaDeck.claim('audio') as HTMLMediaElement;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      mediaDeck.release(player);
    };
    player.volume = latest.current.volume / 100;
    player.muted = latest.current.muted;
    player.src = url;
    player.addEventListener('ended', release);
    player.addEventListener('error', release);
    player.play().catch(release);
    return () => {
      player.removeEventListener('ended', release);
      player.removeEventListener('error', release);
      release();
    };
  }, [cue.at, url]);

  return null;
}
