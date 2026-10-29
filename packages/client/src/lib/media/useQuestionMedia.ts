import { type Playback, playbackPosition, playbackRunning } from '@svoyak/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaDeck } from '@/lib/media/browserDeck';
import type { MediaKind } from '@/lib/media/mediaDeck';
import { serverNow } from '@/net/connection';
import type { MediaPreference } from '@/state/mediaSound';

/** What stands between a clip and playing by itself: nothing; the browser let it play only
 *  muted (a tap turns the sound on); or the browser refused to start it at all (a tap
 *  plays it). */
export type Blocked = 'none' | 'sound' | 'play';

/** How a media element sounds right now, as a device's preference is kept. */
export function soundOf(element: HTMLMediaElement): MediaPreference {
  return { volume: Math.round(element.volume * 100), muted: element.muted };
}

/** Whether two ways of sounding are the same: a change the app made itself, not a choice. */
export function sameSound(left: MediaPreference, right: MediaPreference): boolean {
  return left.volume === right.volume && left.muted === right.muted;
}

/** The shared playback a clip follows (D-88), and the game's pause, which stands it still
 *  where it was. */
export interface Followed {
  playback: Playback;
  frozenAt: number | null;
}

/** How far a device may drift from the shared point before it is put back. */
const DRIFT_SECONDS = 0.75;
/** Whether the shared clip is running right now and not past its end — what a device
 *  following it should be doing. */
function sharedRuns(element: HTMLMediaElement, followed: Followed): boolean {
  const { playback, frozenAt } = followed;
  const target = playbackPosition(playback, frozenAt, serverNow());
  const pastEnd = Number.isFinite(element.duration) && target >= element.duration;
  return playbackRunning(playback, frozenAt !== null) && !pastEnd;
}

/** How often a clip that should be running is checked on. */
const WATCHDOG_MS = 1_000;

/** Plays one of a question's clips through the app's media deck (D-67). A clip that
 *  `follows` a shared playback (D-88) goes where it goes — the point, playing or paused,
 *  held for an answer or the game's pause — seeking back whenever it drifts; one that does
 *  not (a question looked back at) stands at its start for this device's own player. It
 *  starts itself rather than trusting `autoplay`, falls back to a muted start (video) or a
 *  tap to play when the browser refuses, plays at this device's media sound, and turns
 *  whatever the person does to the volume into their choice (D-65). Hands back the element's
 *  container, the element itself (for the player bar), what (if anything) is blocking it,
 *  and the tap that unblocks it. Longer than most files on purpose: every effect here moves
 *  the same element through the same refs, and split apart they would have to share them. */
export function useQuestionMedia(media: {
  kind: MediaKind;
  url: string;
  className: string;
  /** The shared playback to follow; absent for a clip this device plays on its own. */
  follows: Followed | undefined;
  sound: MediaPreference;
  onChoose: (sound: MediaPreference) => void;
  onFailed: () => void;
  /** The clip has played to its end. */
  onEnded?: () => void;
}): {
  container: (element: HTMLDivElement | null) => void;
  element: HTMLMediaElement | null;
  blocked: Blocked;
  unblock: () => void;
  playHere: () => void;
  detach: () => void;
} {
  const { kind, url, className, follows, sound, onChoose, onFailed, onEnded } = media;
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [element, setElement] = useState<HTMLMediaElement | null>(null);
  const [blocked, setBlocked] = useState<Blocked>('none');
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const elementRef = useRef<HTMLMediaElement | null>(null);
  const applied = useRef(sound);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const followsRef = useRef(follows);
  followsRef.current = follows;
  // Playing its own copy since the person's own tap (D-88): left alone until the host's
  // next move, which brings every device back to the shared clip.
  const detachedRef = useRef(false);
  const latest = useRef({ onChoose, onFailed, onEnded });
  latest.current = { onChoose, onFailed, onEnded };
  // The clip's end, said once a play: when the browser says so, or — for a device a moment
  // behind the shared clip, put straight onto its end — when the shared clip is past it,
  // which a browser never reports as an end of its own.
  const endReported = useRef(false);
  const reportEnd = useCallback(() => {
    if (endReported.current) return;
    endReported.current = true;
    latest.current.onEnded?.();
  }, []);

  const applySound = useCallback((element: HTMLMediaElement, next: MediaPreference) => {
    applied.current = next;
    element.volume = next.volume / 100;
    element.muted = next.muted;
  }, []);

  const start = useCallback(
    (element: HTMLMediaElement) => {
      element.play().then(
        () => setBlocked('none'),
        (error: unknown) => {
          const refused = error instanceof DOMException && error.name === 'NotAllowedError';
          // Cut short some other way, a start is left to the watchdog below, which sees
          // whether the clip actually runs — whatever the browser said about it.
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

  /** Puts the clip where the shared playback says, playing or not — nothing for a clip this
   *  device plays on its own, or one not loaded far enough to seek. */
  const align = useCallback(
    (element: HTMLMediaElement) => {
      const followed = followsRef.current;
      if (!followed || detachedRef.current) return;
      if (element.readyState < HTMLMediaElement.HAVE_METADATA) return;
      const { playback, frozenAt } = followed;
      const target = playbackPosition(playback, frozenAt, serverNow());
      const ended = Number.isFinite(element.duration) && target >= element.duration;
      if (Math.abs(element.currentTime - target) > DRIFT_SECONDS || ended) {
        element.currentTime = ended ? element.duration : target;
      }
      if (ended) reportEnd();
      const running = playbackRunning(playback, frozenAt !== null) && !ended;
      if (running && element.paused) start(element);
      if (!running && !element.paused) element.pause();
    },
    [start, reportEnd],
  );

  useEffect(() => {
    if (!container) return;
    endReported.current = false;
    const element = mediaDeck.claim(kind) as HTMLMediaElement;
    elementRef.current = element;
    setElement(element);
    setBlocked('none');

    const onVolumeChange = () => {
      const now = soundOf(element);
      if (sameSound(now, applied.current)) return;
      applied.current = now;
      setBlocked((current) => (current === 'sound' && !now.muted ? 'none' : current));
      latest.current.onChoose(now);
    };
    const onLoaded = () => align(element);
    // A device that falls behind or runs ahead is put back on the shared point.
    const onTimeUpdate = () => {
      if (followsRef.current && !element.paused) align(element);
    };
    // However it got going — a tap, a retry — once it really plays, nothing is blocking it.
    const onPlaying = () => setBlocked((current) => (current === 'play' ? 'none' : current));
    const onError = () => latest.current.onFailed();
    const onClipEnded = () => reportEnd();

    element.className = className;
    // The app's own player bar stands in for the browser's (D-88).
    element.controls = false;
    element.preload = 'auto';
    element.setAttribute('playsinline', '');
    applySound(element, applied.current);
    element.addEventListener('volumechange', onVolumeChange);
    element.addEventListener('loadedmetadata', onLoaded);
    element.addEventListener('timeupdate', onTimeUpdate);
    element.addEventListener('playing', onPlaying);
    element.addEventListener('error', onError);
    element.addEventListener('ended', onClipEnded);
    element.src = url;
    container.appendChild(element);

    return () => {
      element.removeEventListener('volumechange', onVolumeChange);
      element.removeEventListener('loadedmetadata', onLoaded);
      element.removeEventListener('timeupdate', onTimeUpdate);
      element.removeEventListener('playing', onPlaying);
      element.removeEventListener('error', onError);
      element.removeEventListener('ended', onClipEnded);
      elementRef.current = null;
      setElement(null);
      mediaDeck.release(element);
    };
  }, [container, kind, url, className, applySound, align, reportEnd]);

  useEffect(() => {
    const element = elementRef.current;
    if (element) applySound(element, sound);
  }, [sound, applySound]);

  // A phone may refuse, or quietly drop, a start it did not see its owner tap for — and
  // does not always say so. So what counts is whether the clip actually runs: one that
  // should and whose time has not moved gets one more try, and then the tap that starts
  // it, which every browser allows (D-88).
  useEffect(() => {
    if (!follows) return;
    let lastTime = -1;
    let stuckChecks = 0;
    const watchdog = window.setInterval(() => {
      const current = elementRef.current;
      const followed = followsRef.current;
      if (!current || !followed || detachedRef.current || blockedRef.current !== 'none') return;
      const shouldRun = sharedRuns(current, followed);
      const moving = !current.paused && current.currentTime !== lastTime;
      lastTime = current.currentTime;
      if (!shouldRun || moving) {
        stuckChecks = 0;
        return;
      }
      stuckChecks += 1;
      if (stuckChecks === 1) align(current);
      else setBlocked('play');
    }, WATCHDOG_MS);
    return () => window.clearInterval(watchdog);
  }, [follows, align]);

  // Whenever the shared playback moves — the host's controls, a hold, the game's pause —
  // the clip follows.
  const playback = follows?.playback;
  const frozenAt = follows?.frozenAt ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the playback's own fields are what change; `align` reads them through its ref.
  useEffect(() => {
    // The host moved it: whatever this device was playing on its own, it follows again, and
    // its end is news again.
    detachedRef.current = false;
    endReported.current = false;
    const current = elementRef.current;
    if (current) align(current);
  }, [align, playback?.playing, playback?.at, playback?.anchoredAt, playback?.heldSince, frozenAt]);

  const unblock = useCallback(() => {
    const element = elementRef.current;
    if (!element) return;
    // Inside the tap itself — the gesture is what the browser was waiting for.
    if (blocked === 'sound') element.muted = false;
    element.play().then(
      () => {
        setBlocked('none');
        align(element);
      },
      () => undefined,
    );
  }, [blocked, align]);

  /** This device's own tap on ▶ (D-88): back onto the shared clip where it is running,
   *  otherwise its own copy — from the start, once it has run out. Being the person's own
   *  tap, every browser lets it play. */
  const playHere = useCallback(() => {
    const element = elementRef.current;
    const followed = followsRef.current;
    if (!element) return;
    const joins = followed !== undefined && sharedRuns(element, followed);
    detachedRef.current = !joins;
    if (!joins && element.ended) element.currentTime = 0;
    element.play().then(
      () => {
        setBlocked('none');
        align(element);
      },
      () => setBlocked('play'),
    );
  }, [align]);

  /** This device goes its own way until the host's next move — its own pause, seek or
   *  replay. */
  const detach = useCallback(() => {
    detachedRef.current = true;
    setBlocked('none');
  }, []);

  return { container: setContainer, element, blocked, unblock, playHere, detach };
}
