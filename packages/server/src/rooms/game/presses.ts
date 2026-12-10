import type { OpenQuestion } from '@svoyak/protocol';

/** Each collected press of a settled race, kept on the question in milliseconds after the
 *  buzzers opened, for every card to show how fast its seat was. */
export function recordPresses(open: OpenQuestion, buzzes: Map<number, number>): void {
  if (!open.race) return;
  const { openedAt } = open.race;
  open.presses = Object.fromEntries(
    [...buzzes].map(([seat, at]) => [seat, Math.round(at - openedAt)]),
  );
}

/** A press that came after the race was won: added to the times, once per seat, so its card
 *  shows by how much it lost. Says whether it changed anything. */
export function noteLatePress(open: OpenQuestion, seat: number, at: number): boolean {
  if (!open.race || seat in (open.presses ?? {})) return false;
  open.presses = { ...open.presses, [seat]: Math.round(at - open.race.openedAt) };
  return true;
}
