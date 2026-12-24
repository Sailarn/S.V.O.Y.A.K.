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

/** The lines the later view has and the earlier one had not. */
function freshLines(before: SoundView, after: SoundView): SoundView['feed'] {
  const known = new Set(before.feed.map((entry) => entry.id));
  return after.feed.filter((entry) => !known.has(entry.id));
}

/** The moments of the game that happened between two views of the room (D-89): a
 *  round and its themes announced, a special question's card (a cat's hand-over), a final
 *  theme struck, the final's writing, and the end. How a question went is `resultMoments`.
 *  Every device works them out for itself from what it is told; nothing about them is sent. */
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

  if (freshLines(before, after).some((entry) => entry.event === 'themeStruck')) {
    moments.push('themeStruck');
  }
  if (after.phase === 'ended' && before.phase !== 'ended') moments.push('winner');
  return moments;
}

/** The points each right answer among these lines brought: a verdict's, or a module cell's
 *  accepted result (D-225). */
function pointsWon(lines: SoundView['feed']): number[] {
  return lines.flatMap(({ detail }) => {
    if (detail?.kind === 'verdict' && detail.outcome === 'right') return [detail.delta];
    if (detail?.kind === 'moduleScore' && detail.delta > 0) return [detail.delta];
    return [];
  });
}

/** Whether these lines hold a wrong answer: a verdict, or the host's word inside a module —
 *  unless the module sounds its own. */
function wrongAmong(lines: SoundView['feed']): boolean {
  return lines.some(({ detail }) => {
    if (detail?.kind === 'verdict') return detail.outcome === 'wrong';
    return detail?.kind === 'moduleJudged' && detail.outcome === 'wrong' && !detail.quiet;
  });
}

/** How a question just went, as the one sound it makes (D-228): the first of these the room's
 *  set has a sound for, and nothing when the list is empty. However many answers were judged
 *  at once, somebody right is one applause — the big one for {@link BIG_APPLAUSE_POINTS} or
 *  more — and nobody right is one «wrong», also when it ended the question. «Nobody» is for a
 *  question that ended with no answer to judge. */
export function resultMoments(before: SoundView, after: SoundView): readonly SoundMoment[] {
  const fresh = freshLines(before, after);
  const won = pointsWon(fresh);
  if (won.length > 0) {
    return Math.max(...won) >= BIG_APPLAUSE_POINTS ? ['rightBig', 'right'] : ['right'];
  }

  const open = after.game?.open;
  const earlier = before.game?.open;
  const shownNow = Boolean(
    open?.reveal && !(earlier && sameQuestion(earlier, open) && earlier.reveal),
  );
  if (wrongAmong(fresh)) return shownNow ? ['wrong', 'nobody'] : ['wrong'];

  const verdicts = Object.values(open?.verdicts ?? {});
  const anyRight = verdicts.some((verdict) => verdict.outcome === 'right');
  return shownNow && !anyRight ? ['nobody'] : [];
}
