import type { RoomRecord } from '../rooms/room.ts';

/** A clock, by its place in the game, and its time: a deadline as the milliseconds left, a
 *  start (`…Since`, `…At`) as the server time it began. */
export type Clocks = Record<string, number>;

const DEADLINE = /Deadline$/;
const START = /(Since|PausedAt)$/;
/** How deep into the game the clocks are looked for: the game, its open question, and what
 *  the question holds (the race, a stake, a module cell). */
const DEPTH = 3;

function collect(value: unknown, path: string, depth: number, now: number, found: Clocks): void {
  if (depth > DEPTH || typeof value !== 'object' || value === null || Array.isArray(value)) {
    return;
  }
  for (const [key, inner] of Object.entries(value)) {
    const place = path ? `${path}.${key}` : key;
    if (typeof inner === 'number' && DEADLINE.test(key)) found[place] = inner - now;
    else if (typeof inner === 'number' && START.test(key)) found[place] = inner;
    else collect(inner, place, depth + 1, now, found);
  }
}

/** Every clock the game has running at `now` (D-207): what a host's press or a jump in the
 *  game is read against afterwards. Empty outside a game. */
export function clocksOf(room: RoomRecord | undefined, now: number): Clocks {
  const found: Clocks = {};
  collect(room?.game, '', 1, now, found);
  return found;
}

/** Where the game stands, in the few fields that make a question's life: a change in any of
 *  them is a step worth a line. */
export function flowOf(room: RoomRecord): Record<string, unknown> {
  const game = room.game;
  const open = game?.open;
  return {
    phase: room.endedAt !== null ? 'ended' : room.startedAt === null ? 'lobby' : 'playing',
    round: game ? game.roundIndex + 1 : null,
    paused: game?.pausedSince != null,
    show: game?.show?.step ?? null,
    question: open
      ? {
          kind: open.kind,
          theme: open.themeIndex,
          question: open.questionIndex,
          announcing: open.announcing,
          step: open.step,
          armed: open.race !== null,
          winner: open.race?.winnerSeat ?? null,
          writing: open.answerDeadline !== null && open.allAnswer !== undefined,
          revealed: open.reveal !== null,
        }
      : null,
  };
}
