import { folderFor, type Question } from '@svoyak/siq';

/** What a pack's audio file is called: a module's content names its song by the file. */
const AUDIO_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i;

/** The pack's audio files a module cell's content names — the song of a `pack-audio` field —
 *  so a module's music is on each screen before its cell opens, as a question's is. */
export function moduleSongs(question: Question): string[] {
  const content = question.module?.content;
  if (typeof content !== 'object' || content === null) return [];
  return Object.values(content)
    .filter((value): value is string => typeof value === 'string' && AUDIO_FILE.test(value))
    .map((name) => `${folderFor('audio')}/${name}`);
}
