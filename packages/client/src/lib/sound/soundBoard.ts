import type { SoundChoice } from '@svoyak/protocol';
import { soundUrl } from '@/net/sounds';

/** A sound that is playing: its volume can follow the settings, and it can be stopped —
 *  at once, or faded out so it does not click off mid-note. */
export interface PlayingSound {
  setVolume: (level: number) => void;
  stop: () => void;
  fadeOut: () => void;
}

const FADE_SECONDS = 0.25;

let context: AudioContext | null = null;
const loaded = new Map<SoundChoice, Promise<AudioBuffer | null>>();

/** The one audio context the game's sounds play through (D-89) — made on the person's first
 *  tap, which is what lets iPhones play anything at all. Null before that, or where the
 *  browser has none. */
function audioContext(create: boolean): AudioContext | null {
  if (!context && create && typeof AudioContext !== 'undefined') context = new AudioContext();
  return context;
}

/** Starts the game's sound (D-89) on the person's own tap, and keeps it running: iPhones
 *  suspend an audio context nobody has touched. */
export function unlockSounds(): void {
  const current = audioContext(true);
  if (current?.state === 'suspended') void current.resume();
}

function bufferOf(current: AudioContext, sound: SoundChoice): Promise<AudioBuffer | null> {
  let buffer = loaded.get(sound);
  if (!buffer) {
    buffer = fetch(soundUrl(sound))
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        return response.arrayBuffer();
      })
      .then((bytes) => current.decodeAudioData(bytes))
      .catch(() => {
        // Not kept: a host's sound the server lost comes back once their browser resends it.
        loaded.delete(sound);
        return null;
      });
    loaded.set(sound, buffer);
  }
  return buffer;
}

/** Plays one of the game's sounds at `level` (0–1), looping for music. Silent — and never an
 *  error — before the person's first tap, or when the file will not load: a sound is never
 *  something the game waits on. */
export function playSound(
  sound: SoundChoice,
  level: number,
  options: { loop?: boolean; onEnded?: () => void } = {},
): PlayingSound {
  const current = audioContext(false);
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  const gain = current?.createGain() ?? null;
  if (current && gain) {
    gain.gain.value = level;
    gain.connect(current.destination);
    void bufferOf(current, sound).then((buffer) => {
      if (!buffer || stopped) return;
      source = current.createBufferSource();
      source.buffer = buffer;
      source.loop = options.loop === true;
      source.connect(gain);
      if (options.onEnded) source.onended = options.onEnded;
      source.start();
    });
  }
  return {
    setVolume: (next) => {
      if (gain) gain.gain.value = next;
    },
    stop: () => {
      stopped = true;
      source?.stop();
      gain?.disconnect();
    },
    fadeOut: () => {
      stopped = true;
      if (!current || !gain) return;
      const end = current.currentTime + FADE_SECONDS;
      gain.gain.setValueAtTime(gain.gain.value, current.currentTime);
      gain.gain.linearRampToValueAtTime(0, end);
      source?.stop(end);
      window.setTimeout(() => gain.disconnect(), FADE_SECONDS * 1000);
    },
  };
}
