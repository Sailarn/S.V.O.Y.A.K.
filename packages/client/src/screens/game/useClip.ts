import { useEffect, useState } from 'react';

export interface ClipState {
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
export function useClip(element: HTMLMediaElement | null): ClipState | null {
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
