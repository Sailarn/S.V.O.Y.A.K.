import type { Clocks } from './flow.ts';

/** Messages the log already has lines of its own for, or that say nothing about the game. */
const NOTED_ELSEWHERE = new Set(['ping', 'diag', 'presence', 'buzz', 'pass_question', 'join']);
/** How much of any text in a move is kept: enough to recognise it. */
const TEXT_KEPT = 120;

function trimmed(value: unknown): unknown {
  if (typeof value === 'string') return value.slice(0, TEXT_KEPT);
  if (Array.isArray(value)) return value.slice(0, 20).map(trimmed);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, trimmed(inner)]));
  }
  return value;
}

/** A move as the log keeps it (D-207): who made it, what it asked for (texts cut short), its
 *  size, and every clock the game had running the moment it arrived — so "the question
 *  jumped to its answer" can be told apart from "the host pressed on with 9 s left". Null for
 *  what the log notes in its own way. */
export function moveNote(
  message: object,
  context: { who: object | null; clocks: Clocks; bytes: number },
): Record<string, unknown> | null {
  const { t, ...asked } = message as { t?: unknown };
  if (typeof t !== 'string' || NOTED_ELSEWHERE.has(t)) return null;
  return {
    kind: 'move',
    t,
    ...context.who,
    asked: trimmed(asked),
    bytes: context.bytes,
    clocks: context.clocks,
  };
}
