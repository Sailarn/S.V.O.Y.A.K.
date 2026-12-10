import { folderFor } from './media.ts';
import type { ContentItem, Pack, Question } from './model.ts';

/** What a pack's audio file is called: a module's content names its song by the file. */
const AUDIO_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i;

/** Where a content item's own file lives inside the pack — the reference itself never
 *  names the folder, only the item's own kind decides it. Null for text, and for a link
 *  that was never pulled into the pack. */
export function packEntryOf(item: ContentItem): string | null {
  if (item.source !== 'pack' || item.kind === 'text') return null;
  return `${folderFor(item.kind)}/${item.value}`;
}

/** The pack's audio files a module cell's content names — the song of a `pack-audio` field —
 *  so a module's music is on each screen before its cell opens, as a question's is. */
export function moduleSongs(question: Question): string[] {
  const content = question.module?.content;
  if (typeof content !== 'object' || content === null) return [];
  return Object.values(content)
    .filter((value): value is string => typeof value === 'string' && AUDIO_FILE.test(value))
    .map((name) => `${folderFor('audio')}/${name}`);
}

/** Every pack file a question shows before its answer — its prompt, lettered options and a
 *  module cell's songs. The answer's own media is left out: it loads at the reveal, so a
 *  preloaded file never gives an answer away. */
function questionEntries(question: Question): string[] {
  const items = [
    ...question.prompt,
    ...(question.options ?? []).flatMap((option) => option.content),
  ];
  const entries = items.map(packEntryOf).filter((entry) => entry !== null);
  return [...entries, ...moduleSongs(question)];
}

/** Every pack file a round still shows, once each: the questions `skip` leaves in (all of
 *  them when it says nothing). Never which question a file is for. */
export function roundMediaEntries(
  pack: Pack,
  roundIndex: number,
  skip: (themeIndex: number, questionIndex: number) => boolean = () => false,
): string[] {
  const entries = new Set<string>();
  pack.rounds[roundIndex]?.themes.forEach((theme, themeIndex) => {
    theme.questions.forEach((question, questionIndex) => {
      if (skip(themeIndex, questionIndex)) return;
      for (const entry of questionEntries(question)) entries.add(entry);
    });
  });
  return [...entries];
}
