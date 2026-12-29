import { z } from 'zod';
import { SoundMap } from './sounds.ts';

/** Only the rules the game needs today. SIGame's full set arrives with the engine.
 *  `thinkSeconds` and `answerSeconds` are two separate clocks (D-54): the table's own time
 *  to produce a buzz, and whoever wins one's own time to answer once they have the floor —
 *  a seat that buzzes in late still gets the full `answerSeconds`, not whatever happened to
 *  be left on the table's own clock. */
/** How fast a question's text may be read out, characters a second, and SIGame's own
 *  default. */
export const READING_SPEED = { min: 5, max: 60, standard: 20 } as const;

export const GameRules = z.object({
  /** Seconds the table has to buzz in before this attempt at the question closes for lack
   *  of one — paused whenever somebody currently holds the floor, so it is spent only on
   *  actual waiting, never on judging or thinking. */
  thinkSeconds: z.number().int().min(5).max(120),
  /** Seconds a seat has to answer once it holds the floor — a fresh window every time,
   *  the same for whoever wins it. */
  answerSeconds: z.number().int().min(5).max(120),
  /** An early press — before the buzzers open — locks that seat's button for a while
   *  (`falseStartSeconds`), then lets it press again (D-69). Off: an early press is ignored. */
  falseStart: z.boolean(),
  falseStartSeconds: z.number().int().min(1).max(10),
  penalty: z.boolean(),
  automatic: z.boolean(),
  /** Only the watcher role plays sound by default; host and players start muted (D-57).
   *  Any device that touches its own volume keeps it from then on, whatever this says. */
  watchersOnlySound: z.boolean(),
  /** A final played SIGame's way (D-73) takes only players with a score above zero; on,
   *  every seated player plays it. Set before the start. */
  finalForEveryone: z.boolean(),
  /** SIGame's final plays every theme, not just the one struck down to: after each, the
   *  striking starts over among the themes left (D-145). Off, absent included. Set before the
   *  start. */
  finalAllThemes: z.boolean().optional(),
  /** How a buzzer race is settled (D-152): `first` — the earliest press, by each phone's own
   *  time (D-07), the default, absent included; `random` — SIGame's `RandomWithinInterval`,
   *  anyone who pressed within a short window of the first press, drawn at random. Set
   *  before the start. */
  buzzerMode: z.enum(['first', 'random']).optional(),
  /** `classic` — the right answer takes the turn to pick, the default, absent included;
   *  `turns` — SIGame's turn-taking (`GameMode.TurnTaking`, D-152): the turn passes along the
   *  seats after every question, and each ordinary question is the picker's own, no risk.
   *  Set before the start. */
  gameMode: z.enum(['classic', 'turns']).optional(),
  /** Players may appeal a verdict and the table votes (D-151); on — the default, absent
   *  included — or off. Set before the start. */
  appeals: z.boolean().optional(),
  /** SIGame's `PartialText`: a question's text comes up as if read out, at `readingSpeed`
   *  characters a second, and the buzzers open by themselves once it is all on screen. Off,
   *  absent included. Set before the start. */
  partialText: z.boolean().optional(),
  /** SIGame's `ReadingSpeed`, characters a second; 20 when absent. */
  readingSpeed: z.number().int().min(READING_SPEED.min).max(READING_SPEED.max).optional(),
  /** A wrong guess on a number question tells the table whether the answer is higher or
   *  lower (D-224). Off, absent included: only the guess itself shows. The host may switch it
   *  while the game runs. */
  numberHint: z.boolean().optional(),
  /** A question with lettered choices is worth less with every wrong one tapped (D-244), as
   *  fewer are left to guess from. Off, absent included. Set before the start. */
  fallingPrice: z.boolean().optional(),
  /** A seated player dropping off or leaving mid-game pauses it for everyone (D-76). The
   *  host may switch it while the game runs. */
  autoPause: z.boolean(),
  /** Which sound each moment of the game plays (D-89, D-103): set by the host's device,
   *  through the room's own sound map, at creation and mid-game. */
  soundMap: SoundMap,
});
export type GameRules = z.infer<typeof GameRules>;

/** The rules the host may change while the game is running (D-57). Everything else in
 *  `GameRules` is set before the start and stays as it was. */
export const LiveRules = GameRules.pick({
  watchersOnlySound: true,
  falseStart: true,
  falseStartSeconds: true,
  autoPause: true,
  numberHint: true,
});
export type LiveRules = z.infer<typeof LiveRules>;
