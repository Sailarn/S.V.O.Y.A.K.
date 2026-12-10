import {
  BIG_APPLAUSE_POINTS,
  type GameView,
  type OpenQuestion,
  type Role,
  type RoomView,
  type SoundMoment,
} from '@svoyak/protocol';
import { SECRET_KINDS } from '@svoyak/siq';
import type { DeviceSound } from '@/state/settings';

/** Whether the game's own sounds play on this device (D-89): its own switch, once somebody
 *  has used it; otherwise the room's rule — everywhere, or on watchers' screens only, the
 *  host's screen standing in when no watcher is there (D-88). */
export function gameSoundsPlayHere(
  device: Pick<DeviceSound, 'gameSounds' | 'gameSoundsChosen'>,
  room: { watchersOnlySound: boolean; role: Role; watcherPresent: boolean },
): boolean {
  if (device.gameSoundsChosen || !device.gameSounds) return device.gameSounds;
  if (!room.watchersOnlySound) return true;
  return room.role === 'watcher' || (room.role === 'host' && !room.watcherPresent);
}

/** What of the room the moments are read from. */
export interface SoundView {
  phase: RoomView['phase'];
  feed: RoomView['feed'];
  game: {
    show: GameView['show'];
    open: OpenQuestion | null;
    final: GameView['final'];
  } | null;
}

/** The presentation's own sounds (D-89): each cuts the one before it, and the last one
 *  ends with the presentation — a round's card may be shorter than its sound. */
export const PRESENTATION_MOMENTS: readonly SoundMoment[] = ['roundBegins', 'roundThemes'];

/** The opening's steps that present themes: the whole game's, and each round's (D-197). */
const THEME_STEPS: ReadonlySet<string> = new Set(['gameThemes', 'roundThemes']);

/** Whether the room is showing a round's card, or themes being presented. */
export function presenting(view: SoundView): boolean {
  const step = view.game?.show?.step;
  return step === 'round' || (step !== undefined && THEME_STEPS.has(step));
}

const KIND_MOMENTS: Partial<Record<OpenQuestion['kind'], SoundMoment>> = {
  stake: 'auction',
  noRisk: 'noRisk',
  forAll: 'forAll',
  stakeAll: 'stakeAll',
};

function sameQuestion(before: OpenQuestion | null | undefined, after: OpenQuestion): boolean {
  return before?.themeIndex === after.themeIndex && before.questionIndex === after.questionIndex;
}

/** The moments of the game that happened between two views of the room (D-89): a
 *  round and its themes announced, a special question's card (a cat's hand-over), a verdict — the big applause for {@link BIG_APPLAUSE_POINTS} or more — a question nobody
 *  got, a final theme struck, the final's writing, and the end. Every device works them out
 *  for itself from what it is told; nothing about them is sent. */
export function soundMomentsBetween(before: SoundView, after: SoundView): SoundMoment[] {
  const moments: SoundMoment[] = [];
  const was = before.game;
  const now = after.game;

  const step = now?.show?.step;
  if (step !== was?.show?.step) {
    if (step === 'round') moments.push('roundBegins');
    // The themes' music plays for the whole game's themes too, not only each round's (D-197).
    if (step !== undefined && THEME_STEPS.has(step)) moments.push('roundThemes');
  }

  const open = now?.open;
  const earlier = was?.open;
  if (open) {
    const same = sameQuestion(earlier, open);
    const kindMoment = KIND_MOMENTS[open.kind];
    if (kindMoment && open.kindAnnounced && !(same && earlier?.kindAnnounced)) {
      moments.push(kindMoment);
    }
    if (SECRET_KINDS.includes(open.kind) && !open.announcing && same && earlier?.announcing) {
      moments.push('cat');
    }
    const writing = open.allAnswer && open.answerDeadline !== null;
    const wasWriting = same && earlier?.answerDeadline != null;
    if (writing && !wasWriting && now?.final) moments.push('finalThinking');
  }

  const known = new Set(before.feed.map((entry) => entry.id));
  const fresh = after.feed.filter((entry) => !known.has(entry.id));
  let rightNow = false;
  for (const entry of fresh) {
    const detail = entry.detail;
    if (entry.event === 'themeStruck') moments.push('themeStruck');
    // A module's right answer is applauded with its accepted result, below; a wrong one now —
    // unless the module sounds its own verdicts.
    if (detail?.kind === 'moduleJudged' && detail.outcome === 'wrong' && !detail.quiet) {
      moments.push('wrong');
    }
    if (entry.event !== 'verdict' || detail?.kind !== 'verdict') continue;
    if (detail.outcome === 'wrong') moments.push('wrong');
    if (detail.outcome === 'right') {
      rightNow = true;
      moments.push(detail.delta >= BIG_APPLAUSE_POINTS ? 'rightBig' : 'right');
    }
  }

  if (open?.reveal && !(earlier && sameQuestion(earlier, open) && earlier.reveal)) {
    const anyRight = Object.values(open.verdicts).some((verdict) => verdict.outcome === 'right');
    // A module cell has no verdicts: its result, accepted, is the scores it moved (D-153).
    const gained = open.module
      ? fresh.flatMap((entry) =>
          entry.event === 'scoreChanged' && entry.detail?.kind === 'score'
            ? [entry.detail.to - entry.detail.from]
            : [],
        )
      : [];
    const best = Math.max(0, ...gained);
    if (best > 0) moments.push(best >= BIG_APPLAUSE_POINTS ? 'rightBig' : 'right');
    else if (!anyRight && !rightNow) moments.push('nobody');
  }

  if (after.phase === 'ended' && before.phase !== 'ended') moments.push('winner');
  return moments;
}
