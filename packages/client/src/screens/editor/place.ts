import type { ItemPath, PackOutline } from '@svoyak/siq/document';

/** Where a warning or a search result is, in words: «Раунд 1 · Кіно · 300». */
export function placeLabel(
  outline: PackOutline,
  path: ItemPath | null,
  words: { pack: string; files: string; untitled: string },
): string {
  if (path === null) return words.files;
  if (path.length === 0) return words.pack;
  const [roundIndex = -1, themeIndex = -1, questionIndex = -1] = path;
  const round = outline.rounds[roundIndex];
  const theme = round?.themes[themeIndex];
  const question = theme?.questions[questionIndex];
  const named = (name: string | undefined) => (name ? name : words.untitled);
  return [
    named(round?.name),
    ...(path.length > 1 ? [named(theme?.name)] : []),
    ...(question ? [String(question.price)] : []),
  ].join(' · ');
}
