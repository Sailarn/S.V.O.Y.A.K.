import { questionClocks, type RoomView } from '@svoyak/protocol';
import { startFinal } from '@svoyak/server/game/final.ts';
import { floorClockDue, startFloorClock } from '@svoyak/server/game/handover.ts';
import { numberGuessesFor } from '@svoyak/server/game/numberPrivacy.ts';
import { pickQuestion } from '@svoyak/server/game/pick.ts';
import { startAnswerPlayback } from '@svoyak/server/game/playback.ts';
import { privateTo } from '@svoyak/server/game/privacy.ts';
import { gameViewOf, startGameRecord } from '@svoyak/server/game/record.ts';
import { startSteps, waitsForItsClip } from '@svoyak/server/game/steps.ts';
import {
  PREVIEW_SEATS,
  type PreviewGame,
  type PreviewMove,
  startingScores,
} from '@/screens/editor/preview/previewGame';
import { nextMove } from '@/screens/editor/preview/previewMoves';
import type { PreviewPack } from '@/screens/editor/preview/previewPack';
import { judgeAloud } from '@/screens/editor/preview/previewVerdicts';
import { afterMedia } from '@/screens/game/stageCommands';
import { DEFAULT_RULES } from '@/state/newGame';

/** The preview reads its files from the editor's own pack, not from any server's. */
const PREVIEW_PACK = 'preview';

/** Opens the question as its round would: picked off the board, or as the final's last theme. */
function openQuestion({ record, pack, cell, scores }: PreviewGame, now: number): void {
  if (pack.rounds[0]?.kind === 'final') {
    const finalists = PREVIEW_SEATS.map((seat) => ({ seat, score: scores[seat] ?? 0 }));
    startFinal(record, pack, finalists);
    return;
  }
  pickQuestion(record, pack, cell, [...PREVIEW_SEATS], now);
}

/** One question played at a table of three made-up players in this browser, by the same rules
 *  the server runs (D-242). It stands where the server's live room does: makes the moves, keeps
 *  the clocks in step after each, and shows every seat its own view. */
export class PreviewTable {
  private readonly game: PreviewGame;
  private readonly listeners = new Set<() => void>();
  private move: PreviewMove | null = null;

  constructor(
    preview: PreviewPack,
    private readonly now: () => number,
  ) {
    this.game = {
      ...preview,
      record: startGameRecord(preview.pack, [...PREVIEW_SEATS]),
      scores: startingScores(preview),
      rules: DEFAULT_RULES,
    };
    openQuestion(this.game, this.now());
    this.settle();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The move the table is waiting for, a new one after each made; null once the answer is on
   *  the screen. */
  waitingFor = (): PreviewMove | null => this.move;

  /** Makes the next move now, whoever's it is. */
  next = (): void => {
    if (!this.move) return;
    this.move.make(this.now());
    this.settle();
    for (const listener of this.listeners) listener();
  };

  /** The clip on screen has played to its end: the question goes on, as it does in a game. */
  mediaEnded = (): void => {
    const open = this.game.record.open;
    if (open && !open.reveal && afterMedia(open)) this.next();
  };

  /** The room as `seat` sees it, its own copy: the record goes on changing underneath. */
  viewOf(seat: number, nameOf: (seat: number) => string): RoomView {
    const { record, rules, scores } = this.game;
    const game = structuredClone(gameViewOf(record));
    const viewer = { host: false, seat };
    if (game.open) {
      game.open = numberGuessesFor(privateTo(game.open, viewer), {
        host: false,
        hints: rules.numberHint === true,
      });
    }
    return {
      roomId: PREVIEW_PACK,
      name: '',
      pin: '',
      packId: PREVIEW_PACK,
      packName: '',
      rules,
      seatCount: PREVIEW_SEATS.length,
      seats: PREVIEW_SEATS.map((each) => ({
        seat: each,
        name: nameOf(each),
        pic: null,
        score: scores[each] ?? 0,
        away: false,
        hidden: false,
        boundName: null,
        ready: false,
      })),
      leftSeats: [],
      host: null,
      watchers: 0,
      phase: 'playing',
      startedAt: null,
      feed: [],
      game,
      stats: {},
      shareShown: false,
      listed: false,
      appealBarred: [],
      voiceLink: null,
    };
  }

  /** Brings the question in line after a change, as the server's step clock does: its first
   *  step starts, a given floor's clock starts, a cat with no question gives its price. */
  private settle(): void {
    const { record, rules } = this.game;
    const now = this.now();
    startSteps(record, now);
    const open = record.open;
    if (open && floorClockDue(open) && !waitsForItsClip(open)) {
      startFloorClock(record, questionClocks(open, rules).answerSeconds, now);
    }
    if (open?.kind === 'secretNoQuestion' && !open.reveal) judgeAloud(this.game, true, now);
    startAnswerPlayback(record, now);
    this.move = nextMove(this.game, now);
  }
}
