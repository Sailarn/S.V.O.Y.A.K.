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

/** A sound the host added of their own (D-90): stored on the server by its content, and
 *  named in a mapping by that content's SHA-256. */
export type CustomSoundId = `mine:${string}`;
const CUSTOM_SOUND_ID = /^mine:[0-9a-f]{64}$/;

/** What a moment can play: one of the library's sounds, or one of the host's own. */
export type SoundChoice = SoundId | CustomSoundId;

export function isCustomSound(choice: SoundChoice): choice is CustomSoundId {
  return choice.startsWith('mine:');
}

/** Where the host's own sounds are uploaded to (POST) and played from (GET, by hash). */
export const SOUNDS_PATH = '/api/sounds';
/** The biggest sound of their own a host may add. */
export const MAX_SOUND_BYTES = 2 * 1024 * 1024;
/** How many sounds of their own a host keeps at most. */
export const MAX_OWN_SOUNDS = 20;

/** The server's answer to an upload: the sound's id, for the mapping. */
export interface SoundUploadResult {
  id: CustomSoundId;
}

/** What each moment plays unless the host maps it otherwise: the sample set's choice. */
export const DEFAULT_SOUND_MAP: Readonly<Record<SoundMoment, SoundChoice | null>> = {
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

const SoundChoiceSchema = z.union([
  z.enum(SOUND_LIBRARY),
  z.custom<CustomSoundId>((value) => typeof value === 'string' && CUSTOM_SOUND_ID.test(value)),
]);

/** The room's mapping, moment by moment: a sound from the library, one of the host's own,
 *  or none. */
export const SoundMap = z.object(
  Object.fromEntries(
    SOUND_MOMENTS.map((moment) => [moment, SoundChoiceSchema.nullable()]),
  ) as Record<SoundMoment, z.ZodNullable<typeof SoundChoiceSchema>>,
);
export type SoundMap = z.infer<typeof SoundMap>;
