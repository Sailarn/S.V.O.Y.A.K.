import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaDeck } from '@/lib/media/browserDeck';
import type { MediaKind } from '@/lib/media/mediaDeck';
import { serverNow } from '@/net/connection';
import type { MediaPreference } from '@/state/mediaSound';

/** What stands between a clip and playing by itself: nothing; the browser let it play only
 *  muted (a tap turns the sound on); or the browser refused to start it at all (a tap
 *  plays it). */
export type Blocked = 'none' | 'sound' | 'play';

function soundOf(element: HTMLMediaElement): MediaPreference {
  return { volume: Math.round(element.volume * 100), muted: element.muted };
}

function sameSound(left: MediaPreference, right: MediaPreference): boolean {
  return left.volume === right.volume && left.muted === right.muted;
}

/** Seeks a freshly loaded clip to where it ought to be by now — the moment the question
 *  opened is a server time, so it is measured on the server's clock (D-07), not this
 *  device's — so a viewer whose connection loaded it late lands close to everyone else. */
function syncToNow(element: HTMLMediaElement, syncAt: number): void {
  const elapsed = (serverNow() - syncAt) / 1000;
  if (elapsed > 0 && Number.isFinite(element.duration) && elapsed < element.duration) {
    element.currentTime = elapsed;
  }
}

/** Plays one of a question's clips through the app's media deck (D-67): starts it itself
 *  rather than trusting `autoplay`, falls back to a muted start (video) or a tap to play when
 *  the browser refuses, stands still while `held` (the host's pause, an answer attempt —
 *  `mediaHeld`) and picks up again after, plays at this device's media sound, and turns
 *  whatever the person does on the player's own volume and mute into their choice (D-65).
 *  Hands back the element's container, what (if anything) is blocking it, and the tap that
 *  unblocks it. */
export function useQuestionMedia(media: {
  kind: MediaKind;
  url: string;
  className: string;
  held: boolean;
  /** When the question opened, for its own clips to catch up to; absent for the answer's. */
  syncAt: number | undefined;
  sound: MediaPreference;
  onChoose: (sound: MediaPreference) => void;
  onFailed: () => void;
  /** The clip has played to its end. */
  onEnded?: () => void;
}): { container: (element: HTMLDivElement | null) => void; blocked: Blocked; unblock: () => void } {
  const { kind, url, className, held, syncAt, sound, onChoose, onFailed, onEnded } = media;
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [blocked, setBlocked] = useState<Blocked>('none');
  const elementRef = useRef<HTMLMediaElement | null>(null);
  const applied = useRef(sound);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const heldRef = useRef(held);
  heldRef.current = held;
  // Waiting for its first start: a clip that loads while held starts once it is let go.
  const waitingToStart = useRef(true);
  const stoppedByHold = useRef(false);
  const latest = useRef({ onChoose, onFailed, onEnded, syncAt });
  latest.current = { onChoose, onFailed, onEnded, syncAt };

  const applySound = useCallback((element: HTMLMediaElement, next: MediaPreference) => {
    applied.current = next;
    element.volume = next.volume / 100;
    element.muted = next.muted;
  }, []);

  const start = useCallback(
    (element: HTMLMediaElement) => {
      waitingToStart.current = false;
      element.play().then(
        () => setBlocked('none'),
        (error: unknown) => {
          const refused = error instanceof DOMException && error.name === 'NotAllowedError';
          if (!refused) return;
          if (kind === 'audio') {
            setBlocked('play');
            return;
          }
          // A browser that refuses sound still lets a video run silently.
          applySound(element, { ...applied.current, muted: true });
          element.play().then(
            // Muted is only a problem when this device wanted sound.
            () => setBlocked(soundRef.current.muted ? 'none' : 'sound'),
            () => setBlocked('play'),
          );
        },
      );
    },
    [kind, applySound],
  );

  useEffect(() => {
    if (!container) return;
    const element = mediaDeck.claim(kind) as HTMLMediaElement;
    elementRef.current = element;
    waitingToStart.current = true;
    stoppedByHold.current = false;
    setBlocked('none');

    const onVolumeChange = () => {
      const now = soundOf(element);
      if (sameSound(now, applied.current)) return;
      applied.current = now;
      setBlocked((current) => (current === 'sound' && !now.muted ? 'none' : current));
      latest.current.onChoose(now);
    };
    const onLoaded = () => {
      const { syncAt: openedAt } = latest.current;
      if (openedAt !== undefined) syncToNow(element, openedAt);
      if (!heldRef.current && waitingToStart.current) start(element);
    };
    const onError = () => latest.current.onFailed();
    const onClipEnded = () => latest.current.onEnded?.();

    element.className = className;
    element.controls = true;
    element.preload = 'auto';
    element.setAttribute('playsinline', '');
    applySound(element, applied.current);
    element.addEventListener('volumechange', onVolumeChange);
    element.addEventListener('loadedmetadata', onLoaded);
    element.addEventListener('error', onError);
    element.addEventListener('ended', onClipEnded);
    element.src = url;
    container.appendChild(element);

    return () => {
      element.removeEventListener('volumechange', onVolumeChange);
      element.removeEventListener('loadedmetadata', onLoaded);
      element.removeEventListener('error', onError);
      element.removeEventListener('ended', onClipEnded);
      elementRef.current = null;
      mediaDeck.release(element);
    };
  }, [container, kind, url, className, applySound, start]);

  useEffect(() => {
    const element = elementRef.current;
    if (element) applySound(element, sound);
  }, [sound, applySound]);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (held && !element.paused) {
      element.pause();
      stoppedByHold.current = true;
      return;
    }
    if (held) return;
    const loaded = element.readyState >= HTMLMediaElement.HAVE_METADATA;
    if (stoppedByHold.current || (waitingToStart.current && loaded)) {
      stoppedByHold.current = false;
      start(element);
    }
  }, [held, start]);

  const unblock = useCallback(() => {
    const element = elementRef.current;
    if (!element) return;
    // Inside the tap itself — the gesture is what the browser was waiting for.
    if (blocked === 'sound') element.muted = false;
    element.play().then(
      () => setBlocked('none'),
      () => undefined,
    );
  }, [blocked]);

  return { container: setContainer, blocked, unblock };
}
