import { DEFAULT_SOUND_MAP } from '@svoyak/protocol';

/** The run as the command line set it, and the bots' timings. */

export const [
  base = '',
  packFile = '',
  playerArg = '8',
  watcherArg = '3',
  gameArg = '1',
  mediaArg = 'media',
] = process.argv.slice(2);
/** `no-media`: the screens skip downloading the rounds' media, to measure the game alone. */
export const LOADS_MEDIA = mediaArg !== 'no-media';
export const PLAYERS = Number(playerArg);
export const WATCHERS = Number(watcherArg);
/** Games played at once, each its own room and table. */
export const GAMES = Number(gameArg);
/** The bots' rooms, private, by this name: `SVOYAK_BOT_ROOM` names the daily check's. */
export const ROOM_NAME = process.env.SVOYAK_BOT_ROOM ?? 'Навантаження';
export const REPORT_EVERY_MS = 60_000;
/** How long the host waits on a state that does not move before giving the question up. */
export const STUCK_MS = 6_000;
/** A person's reaction to a buzzer opening: somewhere in this range. */
export const BUZZ_DELAY_MS = [150, 900] as const;
export const PING_EVERY_MS = 2_000;
export const GAME_LIMIT_MS = 20 * 60_000;
export const RULES = {
  thinkSeconds: 10,
  answerSeconds: 10,
  falseStart: true,
  falseStartSeconds: 3,
  penalty: true,
  automatic: false,
  watchersOnlySound: false,
  finalForEveryone: false,
  autoPause: false,
  soundMap: DEFAULT_SOUND_MAP,
};
