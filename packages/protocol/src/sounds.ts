import { z } from 'zod';

/** Every sound the game ships (D-89): a sample set, for now (`docs/13-sounds.md`). Adding
 *  one is adding its file to the client's `public/sounds/` and its name here. */
export const SOUND_LIBRARY = [
  'answer_wrong',
  'applause_big',
  'applause_final',
  'applause_small',
  'final_delete',
  'final_think',
  'main_menu',
  'question_all',
  'question_noanswers',
  'question_norisk',
  'question_secret',
  'question_stake',
  'question_stake_all',
  'round_begin',
  'round_themes',
  'round_timeout',
] as const;
export type SoundId = (typeof SOUND_LIBRARY)[number];

/** The moments of a game that may play a sound (D-89).
 *  Adding one is adding its name here, its default below, and where it happens. */
export const SOUND_MOMENTS = [
  'roundBegins',
  'roundThemes',
  'cat',
  'auction',
  'noRisk',
  'forAll',
  'stakeAll',
  'right',
  'rightBig',
  'wrong',
  'nobody',
  'themeStruck',
  'finalThinking',
  'winner',
] as const;
export type SoundMoment = (typeof SOUND_MOMENTS)[number];

/** What each moment plays unless the host maps it otherwise: the sample set's choice. */
export const DEFAULT_SOUND_MAP: Readonly<Record<SoundMoment, SoundId | null>> = {
  roundBegins: 'round_begin',
  roundThemes: 'round_themes',
  cat: 'question_secret',
  auction: 'question_stake',
  noRisk: 'question_norisk',
  forAll: 'question_all',
  stakeAll: 'question_stake_all',
  right: 'applause_small',
  rightBig: 'applause_big',
  wrong: 'answer_wrong',
  nobody: 'question_noanswers',
  themeStruck: 'final_delete',
  finalThinking: 'final_think',
  winner: 'applause_final',
};

/** The sound played in the menus — music, not one of the game's moments. */
export const MENU_MUSIC: SoundId = 'main_menu';

/** A right answer worth at least this much gets the big applause. */
export const BIG_APPLAUSE_POINTS = 2_000;

const SoundIdSchema = z.enum(SOUND_LIBRARY);

/** The room's mapping, moment by moment: a sound from the library, or none. */
export const SoundMap = z.object(
  Object.fromEntries(SOUND_MOMENTS.map((moment) => [moment, SoundIdSchema.nullable()])) as Record<
    SoundMoment,
    z.ZodNullable<typeof SoundIdSchema>
  >,
);
export type SoundMap = z.infer<typeof SoundMap>;
