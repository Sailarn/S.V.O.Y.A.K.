/** That many characters with no space among them no longer read as one word. */
const LONG_RUN = /\S{20,}/g;

/** Marks a place to cut at while the text is taken apart; it is never shown. */
const CUT = '\u200B';

/** `text` in the pieces a line may break between: after each slash of a long list written
 *  without spaces («Priest/SOAD/Rammstein/…»). A short name with a slash, as «AC/DC», stays
 *  whole. */
export function partsAtSlashes(text: string): string[] {
  return text.replace(LONG_RUN, (run) => run.replaceAll('/', `/${CUT}`)).split(CUT);
}
