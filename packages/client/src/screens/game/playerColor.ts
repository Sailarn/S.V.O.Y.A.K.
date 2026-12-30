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

const PLAYER_BORDER = [
  'border-player-1',
  'border-player-2',
  'border-player-3',
  'border-player-4',
  'border-player-5',
  'border-player-6',
  'border-player-7',
  'border-player-8',
  'border-player-9',
  'border-player-10',
] as const;

const PLAYER_FILL = [
  'bg-player-1',
  'bg-player-2',
  'bg-player-3',
  'bg-player-4',
  'bg-player-5',
  'bg-player-6',
  'bg-player-7',
  'bg-player-8',
  'bg-player-9',
  'bg-player-10',
] as const;

/** A player's own colour; the line's own when the name is nobody's who plays. */
export function playerColorClass(color: number | undefined): string {
  return color === undefined ? '' : (PLAYER_TEXT[color] ?? '');
}

/** The border of a player's picture, in their colour. */
export function playerBorderClass(color: number | undefined): string {
  return color === undefined ? '' : (PLAYER_BORDER[color] ?? '');
}

/** The head of a player's pin, in their colour. */
export function playerFillClass(color: number | undefined): string {
  return color === undefined ? '' : (PLAYER_FILL[color] ?? '');
}

/** The name before what somebody said: a player's colour, white for the host, light grey for
 *  whoever watches. */
export function speakerClass({ who, role, colors }: FeedEntry): string {
  if (role === 'host') return 'text-fg';
  return playerColorClass(colors?.[who]) || 'text-ink-300';
}
