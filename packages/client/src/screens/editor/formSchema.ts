import type { Language } from '@/i18n/languages';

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

/** The schema's own words in `language`. Each is one string, or one per language —
 *  `{ "uk": …, "ru": …, "en": … }`: one string as it is, otherwise that language's, or
 *  English, or whichever it has. */
function textIn(text: unknown, language: Language): string | undefined {
  if (typeof text === 'string') return text;
  if (!isRecord(text)) return undefined;
  const chosen = text[language] ?? text.en ?? Object.values(text)[0];
  return typeof chosen === 'string' ? chosen : undefined;
}

/** A module's schema as the editor draws it in `language`: every title, description and
 *  option name given per language read in that one, all the way down. */
export function localizedSchema(schema: unknown, language: Language): FormSchema {
  if (!isRecord(schema)) return {};
  const { title, description, enumNames, properties, items, ...rest } = schema;
  // The rest is the schema's own; only its words change.
  const localized = { ...rest } as FormSchema;
  const words = { title: textIn(title, language), description: textIn(description, language) };
  if (words.title !== undefined) localized.title = words.title;
  if (words.description !== undefined) localized.description = words.description;
  if (Array.isArray(enumNames)) {
    localized.enumNames = enumNames.map((name) => textIn(name, language) ?? String(name));
  }
  if (isRecord(properties)) {
    localized.properties = Object.fromEntries(
      Object.entries(properties).map(([name, field]) => [name, localizedSchema(field, language)]),
    );
  }
  if (items !== undefined) localized.items = localizedSchema(items, language);
  return localized;
}
