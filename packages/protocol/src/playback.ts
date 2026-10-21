/** One part's shared playback (D-88) — the question's clip on screen, or the answer's —
 *  which every device follows and only the host moves: playing or paused, and where it
 *  stood (`at`, in seconds) at a moment on the server's clock (`anchoredAt`). A buzzer's
 *  winner answering holds it (`heldSince`), as a pause does. */
export interface Playback {
  playing: boolean;
  at: number;
  anchoredAt: number;
  heldSince: number | null;
}

/** A change the host makes to a part's playback (D-88): play from a point (a replay is
 *  play from 0), pause at one, or seek to one, playing or not. */
export const PLAYBACK_ACTIONS = ['play', 'pause', 'seek'] as const;
export type PlaybackAction = (typeof PLAYBACK_ACTIONS)[number];

/** Which part's playback: the question's clip on screen, or the answer's. */
export const PLAYBACK_PARTS = ['question', 'answer'] as const;
export type PlaybackPart = (typeof PLAYBACK_PARTS)[number];
