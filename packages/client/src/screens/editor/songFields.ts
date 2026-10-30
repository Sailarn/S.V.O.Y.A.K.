import { createContext, useContext } from 'react';
import type { SongDetails } from '@/lib/media/songDetails';
import {
  type FormSchema,
  type JsonObject,
  PACK_AUDIO_FORMAT,
  SONG_FORMATS,
} from '@/screens/editor/formSchema';

// A `pack-audio` field and the fields about its song beside it (`SONG_FORMATS`): choosing a song
// starts it from the top again and fills its artist and title from what the file tells.

/** The pack's audio files, for a `pack-audio` field to choose from, and what each one tells
 *  of its artist and title. */
export interface PackAudio {
  names: readonly string[];
  details: (name: string) => Promise<SongDetails>;
}

export const PackAudioContext = createContext<PackAudio>({
  names: [],
  details: async () => ({}),
});

/** The song the object being edited names, for a start field to play. */
export const ChosenSong = createContext('');

/** The property of an object schema with a format, if any. */
function propertyWith(schema: FormSchema, format: string): string | undefined {
  return Object.entries(schema.properties ?? {}).find(([, field]) => field.format === format)?.[0];
}

/** The property of an object schema that names its song, if any. */
export function songProperty(schema: FormSchema): string | undefined {
  return propertyWith(schema, PACK_AUDIO_FORMAT);
}

/** The object with another song chosen: played from its top again, and its artist and title
 *  whatever the file tells — each one it doesn't kept as it was. */
export function withSong(
  schema: FormSchema,
  value: JsonObject,
  song: { name: string; details: SongDetails },
): JsonObject {
  const next: JsonObject = { ...value };
  const songName = songProperty(schema);
  if (songName) next[songName] = song.name;
  const start = propertyWith(schema, SONG_FORMATS.start);
  if (start) next[start] = 0;
  for (const detail of ['artist', 'title'] as const) {
    const property = propertyWith(schema, SONG_FORMATS[detail]);
    const told = song.details[detail];
    if (property && told) next[property] = told;
  }
  return next;
}

/** An object's fields, their song's among them: the song it names, and how a field changes —
 *  the song's own change carrying the start, artist and title with it. */
export function useSongFields(
  schema: FormSchema,
  value: JsonObject,
  onChange: (value: JsonObject) => void,
) {
  const audio = useContext(PackAudioContext);
  const songName = songProperty(schema);
  const song = songName && typeof value[songName] === 'string' ? value[songName] : '';

  const change = (name: string, next: unknown) => {
    if (name !== songName || typeof next !== 'string') {
      onChange({ ...value, [name]: next });
      return;
    }
    const chosen = withSong(schema, value, { name: next, details: {} });
    onChange(chosen);
    if (next === '') return;
    void audio.details(next).then((details) => {
      onChange(withSong(schema, chosen, { name: next, details }));
    });
  };

  return { song, change };
}
