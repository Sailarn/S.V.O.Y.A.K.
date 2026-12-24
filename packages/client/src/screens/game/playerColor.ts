import type { FeedEntry } from '@svoyak/protocol';

/** Each player's colour, by its number in the feed (D-229). */
const PLAYER_TEXT = [
  'text-player-1',
  'text-player-2',
  'text-player-3',
  'text-player-4',
  'text-player-5',
  'text-player-6',
  'text-player-7',
  'text-player-8',
  'text-player-9',
  'text-player-10',
] as const;

/** A player's own colour; the line's own when the name is nobody's who plays. */
export function playerColorClass(color: number | undefined): string {
  return color === undefined ? '' : (PLAYER_TEXT[color] ?? '');
}

/** The name before what somebody said: a player's colour, white for the host, light grey for
 *  whoever watches. */
export function speakerClass({ who, role, colors }: FeedEntry): string {
  if (role === 'host') return 'text-fg';
  return playerColorClass(colors?.[who]) || 'text-ink-300';
}
