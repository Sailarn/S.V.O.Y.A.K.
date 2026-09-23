import type { OpenQuestion } from '@svoyak/protocol';
import type { BuzzState } from '@/screens/game/BuzzButton';

/** Kinds where a buzzer race decides who gets the floor — `secret`, `stake`, `forAll` and
 *  `stakeAll` all reach it some other way (a hand-over, an auction, or simply everyone at
 *  once), so nobody there ever had a race to lose and no seat but a `secret`/`stake` winner
 *  sees a buzzer of its own at all. */
export function racesForAnAnswerer(kind: OpenQuestion['kind']): boolean {
  return kind !== 'secret' && kind !== 'stake' && kind !== 'forAll' && kind !== 'stakeAll';
}

/** What a seated player's own buzzer shows, from the pieces the server already sends. A
 *  false start (pressed before the buzzers opened) and a wrong answer (pressed, answered,
 *  judged) both shut a seat out of the rest of this question, but they are not the same
 *  thing to the seat itself, so they read differently. Winning the race and being judged
 *  correct are not the same moment either — `thinking` covers the gap between them. A
 *  question the host gave up on while the buzzers sat armed is decided, and a paused game
 *  waits for the host, so in neither case does a buzzer invite a press. */
export function buzzStateFor(
  question: Pick<OpenQuestion, 'race' | 'lockedOut' | 'falseStarts' | 'reveal'> & {
    /** The host has the game paused: nothing may be pressed, whatever else is true. */
    paused?: boolean;
  },
  seat: number,
): BuzzState {
  const { race, lockedOut, falseStarts, reveal, paused = false } = question;
  if (falseStarts.includes(seat)) return 'penalty';
  if (lockedOut.includes(seat)) return 'wrong';
  if (!race) return 'locked';
  if (race.winnerSeat === null) return reveal || paused ? 'locked' : 'armed';
  if (race.winnerSeat !== seat) return 'lost';
  return reveal ? 'won' : 'thinking';
}
