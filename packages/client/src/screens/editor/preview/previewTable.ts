import type { RoomView } from '@svoyak/protocol';
import { startFinal } from '@svoyak/server/game/final.ts';
import { chooseAnswerer, chooseSecretPrice } from '@svoyak/server/game/handover.ts';
import { numberGuessesFor } from '@svoyak/server/game/numberPrivacy.ts';
import { pickQuestion } from '@svoyak/server/game/pick.ts';
import { controlPlayback, startAnswerPlayback } from '@svoyak/server/game/playback.ts';
import { privateTo } from '@svoyak/server/game/privacy.ts';
import { gameViewOf, startGameRecord } from '@svoyak/server/game/record.ts';
import { startSteps } from '@svoyak/server/game/steps.ts';
import {
  PREVIEW_SEATS,
  type PreviewGame,
  type PreviewMove,
  startingScores,
} from '@/screens/editor/preview/previewGame';
import { takeAuction } from '@/screens/editor/preview/previewLeadIn';
import { nextMove } from '@/screens/editor/preview/previewMoves';
import type { PreviewPack } from '@/screens/editor/preview/previewPack';
import { judgeAloud } from '@/screens/editor/preview/previewResults';
import { afterMedia, NO_COMMANDS, type StageCommands } from '@/screens/game/stageCommands';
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

/** One question shown to a table of three made-up players in this browser, by the same rules
 *  the server runs (D-242): «Next» after «Next», to how they did and the answer. */
export class PreviewTable {
  private readonly game: PreviewGame;
  private readonly listeners = new Set<() => void>();
  private move: PreviewMove | null = null;

  constructor(
    preview: PreviewPack,
    private readonly now: () => number,
    random: () => number = Math.random,
  ) {
    this.game = {
      ...preview,
      record: startGameRecord(preview.pack, [...PREVIEW_SEATS]),
      scores: startingScores(preview),
      rules: DEFAULT_RULES,
      random,
    };
    openQuestion(this.game, this.now());
    this.settle();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** What «Next» does now, a new move after each made; null once the answer is on the screen. */
  waitingFor = (): PreviewMove | null => this.move;

  next = (): void => {
    if (this.move) this.make(this.move.make);
  };

  /** What the host's own presses on the stage do; everything else there is only looked at. */
  readonly hostCommands: StageCommands = {
    ...NO_COMMANDS,
    chooseAnswerer: (seat) => this.make((now) => chooseAnswerer(this.game.record, seat, now)),
    choosePrice: (amount) => this.make(() => chooseSecretPrice(this.game.record, amount)),
    placeBid: (amount) => this.make((now) => takeAuction(this.game, amount, now)),
    skipWaiting: () => this.next(),
    controlMedia: (part, action, position) =>
      this.make((now) => {
        const open = this.game.record.open;
        const playback = part === 'answer' ? open?.answerPlayback : open?.playback;
        if (playback) controlPlayback(playback, { action, position }, now);
      }),
  };

  /** The clip on screen has played to its end: the question goes on, as it does in a game. */
  mediaEnded = (): void => {
    const open = this.game.record.open;
    if (open && !open.reveal && afterMedia(open)) this.next();
  };

  /** The room as `seat` sees it - the host, for null - its own copy: the record goes on changing
   *  underneath. */
  viewOf(seat: number | null, nameOf: (seat: number) => string): RoomView {
    const { record, rules, scores } = this.game;
    const game = structuredClone(gameViewOf(record));
    const viewer = { host: seat === null, seat };
    if (game.open) {
      game.open = numberGuessesFor(privateTo(game.open, viewer), {
        host: viewer.host,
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
      seats: PREVIEW_SEATS.map((each, index) => ({
        seat: each,
        name: nameOf(each),
        pic: null,
        color: index,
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

  private make(change: PreviewMove['make']): void {
    change(this.now());
    this.settle();
    for (const listener of this.listeners) listener();
  }

  /** Brings the question in line after a change, as the server does: its first step starts, a
   *  cat with no question gives its price, the answer's clip plays. */
  private settle(): void {
    const { record } = this.game;
    const now = this.now();
    startSteps(record, now);
    const open = record.open;
    if (open?.kind === 'secretNoQuestion' && !open.reveal) judgeAloud(this.game, 'right', now);
    startAnswerPlayback(record, now);
    this.move = nextMove(this.game, now);
  }
}
