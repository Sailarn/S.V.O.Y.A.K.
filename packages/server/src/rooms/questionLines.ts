import { answererPrice, type FeedDetail } from '@svoyak/protocol';
import { boardCellOf, type Cell, type GameRecord } from './game/record.ts';
import { note, type RoomRecord } from './room.ts';

// The heading a question gets in the feed (D-231): which it is and what it is played for, with
// every line that moves a score on it standing under it.

type Heading = Extract<FeedDetail, { kind: 'question' }>;
type Open = NonNullable<GameRecord['open']>;

/** One question of one game, as a key: round, theme, question. */
export function questionKey(game: Pick<GameRecord, 'roundIndex'>, cell: Cell): string {
  return `${game.roundIndex}:${cell.themeIndex}:${cell.questionIndex}`;
}

/** The open question, for its heading. What it is played for may still change: a cat's price
 *  is chosen and an auction won after it came up. A price that falls with every wrong choice
 *  (D-244) stands on the score lines under it; the heading keeps the cell's own. */
export function headingOf(game: GameRecord, open: Open): Heading {
  const { priceDrops: _fallen, ...unfallen } = open;
  return {
    kind: 'question',
    theme: game.rounds[game.roundIndex]?.themes[open.themeIndex]?.name ?? '',
    price: answererPrice(unfallen, boardCellOf(game, open)?.price ?? 0),
    questionKind: open.kind,
    round: game.roundIndex,
    cell: { themeIndex: open.themeIndex, questionIndex: open.questionIndex },
    ...(open.reveal ? { over: true } : {}),
  };
}

function restateHeading(room: RoomRecord, change: Partial<Heading>): void {
  const entry = room.feed?.find((line) => line.id === room.questionNoted?.entryId);
  if (entry?.detail?.kind === 'question') entry.detail = { ...entry.detail, ...change };
}

/** Keeps the open question's heading: written when the question comes up, true to it while it
 *  is played, marked over once it ends. Called on every change of the room, and before a score
 *  line is written. Hands back the heading's id, none with no question open. */
export function noteQuestion(room: RoomRecord): string | undefined {
  const game = room.game;
  const open = game?.open;
  const key = game && open ? questionKey(game, open) : null;
  if (room.questionNoted && room.questionNoted.key !== key) {
    restateHeading(room, { over: true });
    delete room.questionNoted;
  }
  if (!game || !open || key === null) return undefined;

  if (room.questionNoted) restateHeading(room, headingOf(game, open));
  else {
    const detail = headingOf(game, open);
    const entryId = note(room, { kind: 'event', who: '', event: 'question', detail });
    room.questionNoted = { key, entryId };
  }
  return room.questionNoted?.entryId;
}
