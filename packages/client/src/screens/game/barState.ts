import type { RoomView } from '@svoyak/protocol';
import type { BadgeProps } from '@/components/core/Badge';

/** What the bar's state badge says, as a translation key: waiting, the round being played,
 *  paused, or over — a round number means nothing once there is no board left to play,
 *  and a paused game says so above everything else. */
export function barState(room: Pick<RoomView, 'phase' | 'game'>): {
  key: string;
  params?: Record<string, number>;
  tone: NonNullable<BadgeProps['tone']>;
} {
  if (room.phase === 'ended') return { key: 'end.badge', tone: 'accept' };
  if (!room.game) return { key: 'lobby.waiting', tone: 'warn' };
  if (room.game.pausedSince != null) return { key: 'lobby.paused', tone: 'warn' };
  return {
    key: 'lobby.round',
    params: { current: room.game.roundIndex + 1, total: room.game.rounds.length },
    tone: 'neutral',
  };
}
