import type { GameRow, RoomGone } from '@svoyak/protocol';
import { historyDb } from './history.ts';

/** What a minute adds to a game's running costs. */
export interface GameSpend {
  updates: number;
  updateBytes: number;
  mediaBytes: number;
}

export type GameState = Omit<GameRow, keyof GameSpend | 'goneAt' | 'goneHow'>;

/** What a game is now, written over what the history had — its counters are added to, its
 *  peaks only ever rise. */
export function noteGame(game: GameState, added: GameSpend): void {
  historyDb()
    .prepare(
      `insert into games (room_id, pin, name, pack_name, created_at, started_at, ended_at,
         rounds_total, round_reached, peak_screens, peak_players, peak_watchers, updates,
         update_bytes, media_bytes, last_seen_at, paused_host_ms, paused_auto_ms)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict (room_id) do update set
         name = excluded.name, started_at = excluded.started_at, ended_at = excluded.ended_at,
         round_reached = excluded.round_reached,
         peak_screens = max(peak_screens, excluded.peak_screens),
         peak_players = max(coalesce(peak_players, 0), excluded.peak_players),
         peak_watchers = max(coalesce(peak_watchers, 0), excluded.peak_watchers),
         updates = updates + excluded.updates, update_bytes = update_bytes + excluded.update_bytes,
         media_bytes = media_bytes + excluded.media_bytes, last_seen_at = excluded.last_seen_at,
         paused_host_ms = excluded.paused_host_ms, paused_auto_ms = excluded.paused_auto_ms`,
    )
    .run(
      game.roomId,
      game.pin,
      game.name,
      game.packName,
      game.createdAt,
      game.startedAt,
      game.endedAt,
      game.roundsTotal,
      game.roundReached,
      game.peakScreens,
      game.peakPlayers,
      game.peakWatchers,
      added.updates,
      added.updateBytes,
      added.mediaBytes,
      game.lastSeenAt,
      game.pausedHostMs,
      game.pausedAutoMs,
    );
}

export function noteGameGone(roomId: string, how: RoomGone, at = Date.now()): void {
  historyDb()
    .prepare('update games set gone_at = ?, gone_how = ? where room_id = ? and gone_at is null')
    .run(at, how, roomId);
}

const GAME_COLUMNS = `room_id as roomId, pin, name, pack_name as packName,
  created_at as createdAt, started_at as startedAt, ended_at as endedAt,
  rounds_total as roundsTotal, round_reached as roundReached, peak_screens as peakScreens,
  coalesce(peak_players, 0) as peakPlayers, coalesce(peak_watchers, 0) as peakWatchers,
  updates, update_bytes as updateBytes, media_bytes as mediaBytes, last_seen_at as lastSeenAt,
  coalesce(paused_host_ms, 0) as pausedHostMs, coalesce(paused_auto_ms, 0) as pausedAutoMs,
  gone_at as goneAt, gone_how as goneHow`;

/** The games played, newest first. */
export function recentGames(limit: number): GameRow[] {
  return historyDb()
    .prepare(`select ${GAME_COLUMNS} from games order by created_at desc limit ?`)
    .all(limit) as unknown as GameRow[];
}

export function gameRow(roomId: string): GameRow | null {
  const row = historyDb()
    .prepare(`select ${GAME_COLUMNS} from games where room_id = ?`)
    .get(roomId);
  return (row as unknown as GameRow | undefined) ?? null;
}
