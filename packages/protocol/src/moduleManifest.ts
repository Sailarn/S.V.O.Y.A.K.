import { z } from 'zod';

// A module's manifest, `module.json` (docs/03-modules.md §5, D-153): what the game reads
// before running a line of the module's code. Every problem is told as an instruction an AI
// chat can act on with no other context (§9) — the author pastes it back as it is.

/** The module API this game speaks. A module written for another is refused, loudly. */
export const MODULE_API = 1;

/** The manifest's file, at the top of a module's folder. */
export const MODULE_MANIFEST_FILE = 'module.json';

/** A module's own cap, its media included, inside the pack's 200 MB (D-153). */
export const MODULE_MAX_BYTES = 10 * 1024 * 1024;

const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+\.\d+$/;
const ASSET_NAME = /^[a-z][a-z0-9-]*$/;

const Localised = z.object({ uk: z.string().min(1), ru: z.string().min(1), en: z.string().min(1) });

/** A form the editor draws (§8): a JSON Schema object, checked here only for its shape. */
const FormSchema = z.object({ type: z.literal('object') }).passthrough();

export const ModuleAsset = z.object({
  /** How the module asks for it: `game.media.url(name)`. */
  name: z.string().regex(ASSET_NAME),
  /** Its path inside the bundle, under `assets/`. */
  file: z.string().startsWith('assets/'),
  type: z.enum(['image', 'audio', 'video']),
});

export const ModuleManifest = z.object({
  id: z.string().regex(ID),
  version: z.string().regex(VERSION),
  api: z.number().int(),
  name: Localised,
  /** What the module is, in a sentence or two: for the editor's summary of a cell. */
  description: Localised.optional(),
  /** An asset's name, shown on the cell's card and in the editor. */
  icon: z.string().regex(ASSET_NAME).optional(),
  players: z.object({ min: z.number().int().min(1), max: z.number().int().min(1).optional() }),
  content: FormSchema,
  settings: FormSchema,
  limits: z.object({
    /** The most a seat may win or lose, as a multiple of the cell's price. */
    maxScore: z.number().positive().max(100),
  }),
  assets: z.array(ModuleAsset).default([]),
  /** A sample of the cell's content, for «Тест модуля» to start from — a full one, so the test
   *  plays the module through to its end. */
  example: z.unknown().optional(),
});
export type ModuleManifest = z.infer<typeof ModuleManifest>;
export type ModuleAsset = z.infer<typeof ModuleAsset>;

/** What each field must be, in words, for a problem with it. */
const EXPECTED: Record<string, string> = {
  id: 'lowercase letters, digits and single dashes, starting with a letter, like "speed-round"',
  version: 'three whole numbers with dots, like "1.0.0"',
  api: `the number ${MODULE_API}`,
  name: 'an object with "uk", "ru" and "en", each a non-empty string',
  description: 'an object with "uk", "ru" and "en", each a sentence or two on what the module is',
  icon: 'the name of one of the assets listed in "assets"',
  players: 'an object like { "min": 1, "max": 1 } — "max" may be left out',
  content: 'a JSON Schema object: { "type": "object", "properties": { … } }',
  settings: 'a JSON Schema object: { "type": "object", "properties": { … } }',
  limits: 'an object like { "maxScore": 20 } — at most 100',
  example: 'a sample of the cell\'s content, in the shape "content" describes',
  assets:
    'a list of { "name": "intro", "file": "assets/intro.mp4", "type": "video" } (type: image, audio or video)',
};

export type ManifestCheck =
  | { ok: true; manifest: ModuleManifest }
  | { ok: false; problems: string[] };

/** Reads `module.json` as the game will, and says what is wrong with it, field by field. */
export function checkManifest(text: string): ManifestCheck {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      ok: false,
      problems: ['module.json is not valid JSON. Rewrite it as one JSON object, with no comments.'],
    };
  }

  const parsed = ModuleManifest.safeParse(json);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? '')))];
    return {
      ok: false,
      problems: fields.map((field) =>
        field === ''
          ? 'module.json must be one JSON object, { … }.'
          : `module.json: "${field}" must be ${EXPECTED[field] ?? 'set as the module spec says'}.`,
      ),
    };
  }

  const manifest = parsed.data;
  const problems: string[] = [];
  if (manifest.api !== MODULE_API) {
    problems.push(
      `module.json: "api" is ${manifest.api}, but this game speaks module API ${MODULE_API}. Set "api": ${MODULE_API} and follow the spec you were given for it.`,
    );
  }
  const names = manifest.assets.map((asset) => asset.name);
  for (const name of new Set(
    names.filter((candidate, index) => names.indexOf(candidate) !== index),
  )) {
    problems.push(`module.json: two assets are named "${name}". Give each asset its own name.`);
  }
  if (manifest.icon !== undefined && !names.includes(manifest.icon)) {
    problems.push(
      `module.json: "icon" is "${manifest.icon}", which is not in "assets". Add it there, or remove "icon".`,
    );
  }
  if (manifest.players.max !== undefined && manifest.players.max < manifest.players.min) {
    problems.push(
      'module.json: "players.max" is less than "players.min". Make "max" at least "min".',
    );
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, manifest };
}

/** A module's proposed result as the game checks it before the host sees it (§6.9): every
 *  seat seated, at most one entry each, whole points within `limits.maxScore` × the cell's
 *  price either way. Null when it holds; otherwise what is wrong, for the host and the
 *  author. */
export function resultProblem(
  result: { scores: { seat: number; delta: number }[] },
  table: { seats: number[]; price: number; maxScore: number },
): string | null {
  const seen = new Set<number>();
  const cap = table.maxScore * Math.max(1, Math.abs(table.price));
  for (const { seat, delta } of result.scores) {
    if (!table.seats.includes(seat)) return `the result names seat ${seat}, where nobody sits`;
    if (seen.has(seat)) return `the result names seat ${seat} twice`;
    seen.add(seat);
    if (!Number.isInteger(delta)) return `seat ${seat}'s points are not a whole number`;
    if (Math.abs(delta) > cap)
      return `seat ${seat}'s ${delta} points are beyond the module's limit of ${cap}`;
  }
  return null;
}
