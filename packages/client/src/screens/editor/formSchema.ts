// The part of JSON Schema a module's cell form is drawn from (docs/03-modules.md §8).

/** The JSON Schema types the editor draws as fields of their own. */
export const SCHEMA_TYPES = {
  object: 'object',
  array: 'array',
  string: 'string',
  integer: 'integer',
  number: 'number',
  boolean: 'boolean',
} as const;

/** A string naming one of the pack's audio files, chosen from them (D-158). */
export const PACK_AUDIO_FORMAT = 'pack-audio';

/** Fields about the song a `pack-audio` field beside them names: where in it the module starts
 *  playing (a number of seconds, picked by ear), and its artist and title — filled from the
 *  file's tag or name whenever another song is chosen. */
export const SONG_FORMATS = {
  start: 'pack-audio-start',
  artist: 'pack-audio-artist',
  title: 'pack-audio-title',
} as const;

/** The part of JSON Schema the editor draws as fields. */
export interface FormSchema {
  type?: string;
  title?: string;
  properties?: Record<string, FormSchema>;
  items?: FormSchema;
  enum?: unknown[];
  /** Readable names for `enum`'s values, in the same order. */
  enumNames?: string[];
  /** What the field means, shown under it. */
  description?: string;
  default?: unknown;
  /** `pack-audio` (`PACK_AUDIO_FORMAT`): a string naming one of the pack's audio files, chosen
   *  from them (D-158); `SONG_FORMATS`: a field about that song. */
  format?: string;
}

export type JsonObject = Record<string, unknown>;

export const isRecord = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A fresh value for a schema: its default, or an empty one of its type. */
export function emptyOf(schema: FormSchema): unknown {
  if (schema.default !== undefined) return schema.default;
  if (schema.type === SCHEMA_TYPES.object) {
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([name, field]) => [name, emptyOf(field)]),
    );
  }
  if (schema.type === SCHEMA_TYPES.array) return [];
  if (schema.type === SCHEMA_TYPES.integer || schema.type === SCHEMA_TYPES.number) return 0;
  if (schema.type === SCHEMA_TYPES.boolean) return false;
  if (schema.enum?.[0] !== undefined) return schema.enum[0];
  return '';
}
