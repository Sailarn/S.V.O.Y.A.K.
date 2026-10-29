import { createContext, type RefObject, useContext } from 'react';

/** The media editor's player and how long its file is, for every part that marks a moment. */
export interface MediaPlayer {
  player: RefObject<HTMLMediaElement | null>;
  durationMs: number;
}

export const MediaPlayerContext = createContext<MediaPlayer>({
  player: { current: null },
  durationMs: 0,
});

export function useMediaPlayer(): MediaPlayer {
  return useContext(MediaPlayerContext);
}
