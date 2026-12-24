import type { Pack } from '@svoyak/siq';
import { pickQuestion } from './pick.ts';
import type { GameRecord } from './record.ts';

/** A finalist and the score that decides where they strike in the order. */
export interface Finalist {
  seat: number;
  score: number;
}

/** SIGame's own striking order (`ThemeDeletersEnumerator`, D-73): the finalists take turns,
 *  arranged so the highest score strikes last — the last strike before one theme is left.
 *  Finalists tied on score share their turns, each turn listing all of them, for the host to
 *  settle when it comes. */
export function strikeOrder(finalists: Finalist[], themesCount: number): number[][] {
  const turns = finalists.length;
  const order: number[][] = new Array(turns);
  let last = (themesCount - 1) % turns;
  if (last === 0) last = turns;

  const scores = [...new Set(finalists.map((finalist) => finalist.score))].sort(
    (left, right) => right - left,
  );
  let slot = last - 1;
  for (const score of scores) {
    const tied = finalists
      .filter((finalist) => finalist.score === score)
      .map((finalist) => finalist.seat);
    for (let index = 0; index < tied.length; index += 1) {
      order[slot] = tied;
      slot = (slot - 1 + turns) % turns;
    }
  }
  return order;
}

/** The final round's themes still on the board. */
function themesInPlay(game: GameRecord): number[] {
  const round = game.rounds[game.roundIndex];
  return (round?.themes ?? []).flatMap((theme, index) =>
    theme.questions.some((cell) => !cell.played) ? [index] : [],
  );
}

/** Opens the one theme left: its question, as everyone-stakes for the finalists — stake,
 *  then see it, then write, then be judged one by one (D-73, D-72). */
function openFinalQuestion(game: GameRecord, pack: Pack): void {
  const final = game.final;
  const [themeIndex] = themesInPlay(game);
  if (!final || themeIndex === undefined) return;
  const questionIndex =
    game.rounds[game.roundIndex]?.themes[themeIndex]?.questions.findIndex((cell) => !cell.played) ??
    -1;
  if (!pickQuestion(game, pack, { themeIndex, questionIndex }, final.seats)) return;

  const open = game.open;
  if (!open) return;
  // Whatever the pack calls this question, the final plays it with hidden stakes.
  const { stake: _stake, secretPrice: _price, allAnswer: _all, ...rest } = open;
  game.open = {
    ...rest,
    kind: 'stakeAll',
    // The final's theme was struck down to; its stakes come first, with no card before them.
    announcing: false,
    kindAnnounced: false,
    stakeAll: { seats: [...final.seats], pending: [...final.seats], stakes: {} },
  };
}

/** Starts SIGame's final on a round the pack marks `final` (D-73), once: seats the finalists
 *  and sets the striking order, or — a final with a single theme — opens its question at
 *  once. `nobody` when no finalist qualified, `none` when this is not a final round to start. */
export function startFinal(
  game: GameRecord,
  pack: Pack,
  finalists: Finalist[],
): 'striking' | 'question' | 'nobody' | 'none' {
  const round = game.rounds[game.roundIndex];
  if (round?.kind !== 'final' || game.final?.roundIndex === game.roundIndex) return 'none';
  if (game.open !== null) return 'none';
  if (finalists.length === 0) return 'nobody';

  const themes = themesInPlay(game);
  game.final = {
    roundIndex: game.roundIndex,
    seats: finalists.map((finalist) => finalist.seat),
    order: strikeOrder(finalists, themes.length),
    slot: 0,
    struck: [],
  };
  if (themes.length > 1) return 'striking';
  openFinalQuestion(game, pack);
  return 'question';
}

/** Whose turn it is to strike a theme: one seat, or several tied for the host to settle.
 *  Empty when no final is being struck. */
export function strikersNow(game: GameRecord): number[] {
  const final = game.final;
  if (!final || final.roundIndex !== game.roundIndex || game.open !== null) return [];
  return final.order[final.slot] ?? [];
}

/** The host settles a turn shared by finalists tied on score: `seat` takes this one, and
 *  drops out of the other turns the same tie shares. */
export function chooseStriker(game: GameRecord, seat: number): boolean {
  const final = game.final;
  const tied = strikersNow(game);
  if (!final || tied.length < 2 || !tied.includes(seat)) return false;

  final.order = final.order.map((candidates, slot) => {
    if (slot === final.slot) return [seat];
    const sameTie =
      candidates.length === tied.length && candidates.every((entry) => tied.includes(entry));
    return sameTie ? candidates.filter((entry) => entry !== seat) : candidates;
  });
  return true;
}

/** Strikes a theme off the final's board on the turn's own striker — or the host, for them.
 *  A tied turn must be settled first (`chooseStriker`). Once one theme is left, its question
 *  opens. Refuses a theme already struck, or anyone whose turn it is not. */
export function strikeTheme(
  game: GameRecord,
  pack: Pack,
  strike: { striker: number | 'host'; themeIndex: number },
): boolean {
  const final = game.final;
  const [turn, ...tied] = strikersNow(game);
  if (!final || turn === undefined || tied.length > 0) return false;
  if (strike.striker !== 'host' && strike.striker !== turn) return false;
  if (!themesInPlay(game).includes(strike.themeIndex)) return false;

  for (const cell of game.rounds[game.roundIndex]?.themes[strike.themeIndex]?.questions ?? []) {
    cell.played = true;
  }
  final.struck.push(strike.themeIndex);
  final.struckBy = { ...final.struckBy, [strike.themeIndex]: turn };
  final.slot = (final.slot + 1) % final.order.length;
  if (themesInPlay(game).length === 1) openFinalQuestion(game, pack);
  return true;
}

/** SIGame's final with every theme played (`PlayAllQuestionsInFinalRound`, D-145): once the
 *  theme struck down to has been played, the themes struck on the way come back, and the
 *  striking starts over among them — the finalists and their order as the scores now stand —
 *  until every theme has been played. `over` when nothing comes back or nobody is left to
 *  play; the struck themes then stay struck, and the round is finished. */
export function nextFinalTheme(
  game: GameRecord,
  pack: Pack,
  finalists: Finalist[],
): 'striking' | 'question' | 'over' {
  const final = game.final;
  if (!final || final.roundIndex !== game.roundIndex || game.open !== null) return 'over';
  if (final.struck.length === 0 || finalists.length === 0) return 'over';

  const themes = game.rounds[game.roundIndex]?.themes ?? [];
  for (const themeIndex of final.struck) {
    for (const cell of themes[themeIndex]?.questions ?? []) cell.played = false;
  }
  final.struck = [];
  final.struckBy = {};
  final.seats = finalists.map((finalist) => finalist.seat);
  final.order = strikeOrder(finalists, themesInPlay(game).length);
  final.slot = 0;
  if (themesInPlay(game).length > 1) return 'striking';
  openFinalQuestion(game, pack);
  return 'question';
}
