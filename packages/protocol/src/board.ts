import type { BoardTheme } from './game.ts';

/** Whether a cell waits its turn (D-128): in a theme played in order, every question before
 *  it must be off the board — played, or taken off by the host. Never in another theme. */
export function isCellLocked(theme: BoardTheme, questionIndex: number): boolean {
  if (!theme.sequential) return false;
  return theme.questions.slice(0, questionIndex).some((question) => !question.played);
}
