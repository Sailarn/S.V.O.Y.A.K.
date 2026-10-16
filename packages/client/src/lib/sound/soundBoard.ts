import type { SoundId } from '@svoyak/protocol';
import { soundUrl } from '@/net/sounds';

/** A sound to play (D-103): one a room plays, from the server, or one of this device's own,
 *  from its file — a preview, the menu music. */
export type SoundSource =
  | { kind: 'room'; roomId: string; id: SoundId }
  | { kind: 'device'; id: string; file: Blob };

/** A sound that is playing: its volume can follow the settings, and it can be stopped —
 *  at once, or faded out so it does not click off mid-note. */
export interface PlayingSound {
  setVolume: (level: number) => void;
  stop: () => void;
  fadeOut: () => void;
}

const FADE_SECONDS = 0.25;

let context: AudioContext | null = null;
const loaded = new Map<string, Promise<AudioBuffer | null>>();
/** Sounds fetched ahead of their moments, waiting to be decoded once sound is switched on. */
const fetched = new Map<string, { sound: SoundSource; bytes: Promise<ArrayBuffer> }>();

function keyOf(sound: SoundSource): string {
  return `${sound.kind}:${sound.id}`;
}

/** The one audio context the game's sounds play through (D-89) — made on the person's first
 *  tap, which is what lets iPhones play anything at all. Null before that, or where the
 *  browser has none. */
function audioContext(create: boolean): AudioContext | null {
  if (!context && create && typeof AudioContext !== 'undefined') {
    context = new AudioContext();
    context.addEventListener('statechange', tellSoundChange);
    tellSoundChange();
  }
  return context;
}

const soundListeners = new Set<() => void>();

function tellSoundChange(): void {
  for (const listener of soundListeners) listener();
}

/** Whether the game's sound can be heard on this device right now (D-136): switched on by a
 *  tap, and not put to sleep since. */
export function soundIsOn(): boolean {
  return context?.state === 'running';
}

/** Calls `listener` whenever the sound goes on or off. Returns what stops it. */
export function onSoundChange(listener: () => void): () => void {
  soundListeners.add(listener);
  return () => soundListeners.delete(listener);
}

/** Put to sleep by the browser — or, on an iPhone, interrupted by a call or another app. */
function asleep(current: AudioContext): boolean {
  return current.state !== 'running' && current.state !== 'closed';
}

/** Starts the game's sound (D-89) on the person's own tap, and keeps it running: iPhones
 *  suspend an audio context nobody has touched. */
export function unlockSounds(): void {
  const current = audioContext(true);
  if (!current) return;
  if (asleep(current)) void current.resume();
  for (const { sound } of fetched.values()) void bufferOf(current, sound);
}

function bytesOf(sound: SoundSource): Promise<ArrayBuffer> {
  if (sound.kind === 'device') return sound.file.arrayBuffer();
  return fetch(soundUrl(sound.roomId, sound.id)).then((response) => {
    if (!response.ok) throw new Error(`${response.status}`);
    return response.arrayBuffer();
  });
}

function bufferOf(current: AudioContext, sound: SoundSource): Promise<AudioBuffer | null> {
  const key = keyOf(sound);
  let buffer = loaded.get(key);
  if (!buffer) {
    buffer = (fetched.get(key)?.bytes ?? bytesOf(sound))
      .then((bytes) => current.decodeAudioData(bytes))
      .catch(() => {
        // Not kept: a room's sound not on the server yet may be there next time.
        loaded.delete(key);
        fetched.delete(key);
        return null;
      });
    loaded.set(key, buffer);
  }
  return buffer;
}

/** Gets sounds ready before their moments (D-136): decoded at once when sound is on, else
 *  fetched now and decoded the moment it is switched on — so no moment waits on the network
 *  for its sound, nor is cut off by the next one while its sound is still on the way. */
export function preloadSounds(sounds: SoundSource[]): void {
  const current = audioContext(false);
  for (const sound of sounds) {
    const key = keyOf(sound);
    if (current) {
      void bufferOf(current, sound);
      continue;
    }
    if (fetched.has(key)) continue;
    const bytes = bytesOf(sound);
    // A sound that would not come is fetched again by its own moment.
    bytes.catch(() => fetched.delete(key));
    fetched.set(key, { sound, bytes });
  }
}

/** Plays one of the game's sounds at `level` (0–1), looping for music. Silent — and never an
 *  error — before the person's first tap, or when the file will not load: a sound is never
 *  something the game waits on. */
export function playSound(
  sound: SoundSource,
  level: number,
  options: { loop?: boolean; onEnded?: () => void } = {},
): PlayingSound {
  const current = audioContext(false);
  // Put to sleep since — the audio output changed, the system took it back — it is woken
  // again: a page the person has already tapped may do that without another tap.
  if (current && asleep(current)) void current.resume();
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
