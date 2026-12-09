import { presentationSteps } from '@svoyak/protocol';
import { clockNow } from '../game/pause.ts';
import { showQuestion } from '../game/pick.ts';
import { stillReading } from '../game/reading.ts';
import { chooseFirst } from '../game/show.ts';
import { waitsForItsClip } from '../game/steps.ts';
import type { RoomRecord } from '../room.ts';
import { forgetWithRoom } from '../store.ts';
import { armFor } from './buzzer.ts';
import { continueFrom, giveUpIn } from './play.ts';
import { commit } from './session.ts';
import { moveShowOn } from './show.ts';

/** How long the automatic game (D-30, D-152) leaves each moment the host's «Далі» would
 *  end — SIGame's own feel: a card read, a beat before the buzzers, the answer seen. */
const SECONDS = {
  packCard: 8,
  roundResults: 15,
  chooseFirst: 3,
  announcement: 3,
  beforeBuzzers: 1,
  answerShown: 8,
} as const;

/** The host's next move, as the automatic game makes it: what (`run`), how long from now,
 *  and a key saying which moment it ends — the same key twice is the same moment, already
 *  timed. */
interface AutoMove {
  key: string;
  delayMs: number;
  run: () => boolean | Promise<boolean>;
}

const seconds = (value: number) => value * 1000;

/** The move the host would make now, in a room playing the automatic game; null when the
 *  game waits on a player (a pick, a bid, a stake, a strike, writing), on the host's
 *  verdict, on a clip, or when nothing is automatic. */
export function dueMove(room: RoomRecord, now: number): AutoMove | null {
  const game = room.game;
  if (!room.rules.automatic || room.endedAt !== null || !game || game.pausedSince !== null) {
    return null;
  }

  const show = game.show;
  if (show) {
    // Only the cards that wait for the host: the rest move on by their own clock (D-74).
    if (show.until !== null) return null;
    const key = `show:${show.step}:${show.startedAt}`;
    if (show.step === 'chooseFirst') {
      const [first] = show.candidates;
      if (first === undefined) return null;
      return {
        key,
        delayMs: seconds(SECONDS.chooseFirst),
        run: () => chooseFirst(game, first),
      };
    }
    const wait = show.step === 'roundEnd' ? SECONDS.roundResults : SECONDS.packCard;
    return { key, delayMs: seconds(wait), run: () => moveShowOn(room) };
  }

  const open = game.open;
  if (!open) return null;
  // A module cell runs itself; the automatic game only moves on once its answer is shown.
  if (open.module && !open.reveal && !open.announcing) return null;
  const cell = `${game.roundIndex}:${open.themeIndex}:${open.questionIndex}`;

  if (open.reveal) {
    // An appeal's vote holds the answer on screen until it is settled (D-151).
    if (open.appeal) return null;
    return {
      key: `continue:${cell}`,
      delayMs: seconds(SECONDS.answerShown),
      run: () => continueFrom(room),
    };
  }
  if (open.announcing) {
    return {
      key: `announce:${cell}:${open.kindAnnounced}`,
      delayMs: seconds(SECONDS.announcement),
      run: () => showQuestion(game, clockNow(game)),
    };
  }
  const race = open.race;
  if (race && race.winnerSeat === null && open.thinkDeadline !== null && open.pausedAt === null) {
    // Nobody pressed in the table's time: the question ends unanswered, as SIGame's does.
    return {
      key: `timeUp:${cell}:${open.thinkDeadline}`,
      delayMs: Math.max(0, open.thinkDeadline - now),
      run: () => giveUpIn(room),
    };
  }
  const contentDone =
    open.stepStartedAt !== null &&
    open.step >= presentationSteps(open) - 1 &&
    !waitsForItsClip(open) &&
    // Text still being read out opens the buzzers itself once it is.
    !stillReading(open, now);
  // The race not yet open (or open again after a wrong answer), or a floor given — a cat, an
  // auction, a no-risk question — whose answer clock hasn't started.
  const awaitsGo = race === null || (race.winnerSeat !== null && open.answerDeadline === null);
  if (awaitsGo && contentDone) {
    return {
      key: `arm:${cell}:${open.step}`,
      delayMs: seconds(SECONDS.beforeBuzzers),
      run: () => armFor(room),
    };
  }
  return null;
}

/** The one pending automatic move per room. Never persisted: after a restart the next
 *  change times it again. */
const autoTimers = new Map<string, { key: string; timer: ReturnType<typeof setTimeout> }>();
forgetWithRoom(autoTimers, ({ timer }) => clearTimeout(timer));

/** Times the automatic game's next move (D-152), or drops a move no longer due. Called with
 *  every change to the room, as the step and pick clocks are. */
export function syncAutoClock(room: RoomRecord): void {
  const move = dueMove(room, Date.now());
  const scheduled = autoTimers.get(room.roomId);
  if (scheduled && scheduled.key === move?.key) return;

  clearTimeout(scheduled?.timer);
  autoTimers.delete(room.roomId);
  if (!move) return;

  const timer = setTimeout(() => {
    autoTimers.delete(room.roomId);
    // Only if it is still the same moment: the host may have moved on already.
    const still = dueMove(room, Date.now());
    if (still?.key !== move.key) return;
    void Promise.resolve(still.run()).then((moved) => {
      if (moved) commit(room);
    });
  }, move.delayMs);
  timer.unref();
  autoTimers.set(room.roomId, { key: move.key, timer });
}
