import type { ShowState, ShowStep } from '@svoyak/protocol';
import type { GameRecord } from './record.ts';

/** How long each timed card of the show stays up before it moves on by itself (D-74); the
 *  host's «Далі» moves on sooner. The pack's own card has no time: it waits for the host.
 *  The game's themes scroll past, longer the more there are; the round's come one a card. */
export const GAME_THEMES_MS = { minimum: 4_000, base: 2_000, perTheme: 700 } as const;
export const ROUND_MS = 1_500;
/** Long enough to read a theme's name; the table is waiting to play. */
export const ROUND_THEME_MS = 1_000;

/** A seat and its score, for deciding who picks first. */
export interface Standing {
  seat: number;
  score: number;
}

function stepUntil(game: GameRecord, step: ShowStep, now: number): number | null {
  switch (step) {
    case 'gameThemes': {
      const { minimum, base, perTheme } = GAME_THEMES_MS;
      return now + Math.max(minimum, base + perTheme * game.intro.themes.length);
    }
    case 'round':
      return now + ROUND_MS;
    case 'roundThemes':
      return now + ROUND_THEME_MS * (game.rounds[game.roundIndex]?.themes.length ?? 0);
    case 'package':
    case 'chooseFirst':
    case 'roundEnd':
      return null;
  }
}

function cardOf(game: GameRecord, step: ShowStep, now: number): ShowState {
  return { step, startedAt: now, until: stepUntil(game, step, now), candidates: [] };
}

/** The show opens the game (D-74): the pack first. */
export function startShow(game: GameRecord, now = Date.now()): void {
  game.show = cardOf(game, 'package', now);
}

/** A round that is over shows its results (D-92) — for as long as the host wants, the next
 *  round's announcement coming only with their «Далі». */
export function startRoundEnd(game: GameRecord, now = Date.now()): void {
  game.show = cardOf(game, 'roundEnd', now);
}

/** The seats tied on the lowest score — who picks first when a round begins (SIGame's own
 *  rule: the move goes to the player with the least). */
function lowestScores(standings: Standing[]): number[] {
  if (standings.length === 0) return [];
  const lowest = Math.min(...standings.map((standing) => standing.score));
  return standings.filter((standing) => standing.score === lowest).map((standing) => standing.seat);
}

/** The show's next card: the pack, every theme of the game, the round, its themes one by
 *  one — or, from a round's results, the next round's announcement — then the board, the
 *  first pick going to the lowest score, or to the host's choice among several tied
 *  (`chooseFirst`). A final round hands over to its own striking instead
 *  (D-73). Says what came of it: `continued` to another card, `board`, `final`, or `none`
 *  when there is nothing to move on from — no show, or a choice only the host can make. */
export function advanceShow(
  game: GameRecord,
  standings: Standing[],
  now = Date.now(),
): 'continued' | 'board' | 'final' | 'none' {
  const show = game.show;
  if (!show || show.step === 'chooseFirst') return 'none';

  if (show.step === 'roundEnd') {
    game.roundIndex += 1;
    game.show = cardOf(game, 'round', now);
    return 'continued';
  }
  if (show.step === 'package') {
    game.show = cardOf(game, game.intro.themes.length > 0 ? 'gameThemes' : 'round', now);
    return 'continued';
  }
  if (show.step === 'gameThemes') {
    game.show = cardOf(game, 'round', now);
    return 'continued';
  }
  if (show.step === 'round') {
    game.show = cardOf(game, 'roundThemes', now);
    return 'continued';
  }

  if (game.rounds[game.roundIndex]?.kind === 'final') {
    game.show = null;
    return 'final';
  }
  const lowest = lowestScores(standings);
  if (lowest.length > 1) {
    game.show = { ...cardOf(game, 'chooseFirst', now), candidates: lowest };
    return 'continued';
  }
  game.pickerSeat = lowest[0] ?? null;
  game.show = null;
  return 'board';
}

/** The host settles who picks first among the lowest scores tied, and the board comes up. */
export function chooseFirst(game: GameRecord, seat: number): boolean {
  const show = game.show;
  if (show?.step !== 'chooseFirst' || !show.candidates.includes(seat)) return false;
  game.pickerSeat = seat;
  game.show = null;
  return true;
}

/** The show's card stays up for as long as a pause lasted, like every other clock — its
 *  start moves too, so a list scrolling past picks up where it stopped. */
export function holdShow(show: ShowState | null, pauseMs: number): void {
  if (!show) return;
  show.startedAt += pauseMs;
  if (show.until !== null) show.until += pauseMs;
}
