import type { Question } from '../model.ts';
import { parsePackage } from '../parse.ts';
import { THEME_QUESTION_ATTRIBUTE } from '../svoyak.ts';
import { encodeAttribute } from './text.ts';
import { serializeXml, type XmlElement } from './xmlTree.ts';

/** One question as the game reads it, for the editor's preview (D-115) and for checking
 *  that what the editor writes plays: the game's own reader, on a pack holding only it. */
export function questionModel(question: XmlElement, themeQuestion = ''): Question {
  // The theme's question rides on the theme, as in the pack (D-129).
  const asked = themeQuestion
    ? ` ${THEME_QUESTION_ATTRIBUTE}="${encodeAttribute(themeQuestion)}"`
    : '';
  const xml = `<package name="Preview" version="5"><rounds><round name="R"><themes><theme name="T"${asked}><questions>${serializeXml({ nodes: [question] })}</questions></theme></themes></round></rounds></package>`;
  const [read] = parsePackage(xml).rounds[0]?.themes[0]?.questions ?? [];
  if (!read) throw new Error('The game read no question.');
  return read;
}
