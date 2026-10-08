import type { Question } from '../../model.ts';
import { parsePackage } from '../../parse.ts';
import { serializeXml, type XmlElement } from '../xmlTree.ts';

/** How the game reads a question the editor wrote: the judge that matters (D-120). */
export function played(question: XmlElement): Question {
  const xml = `<package name="P" version="5"><rounds><round name="R"><themes><theme name="T"><questions>${serializeXml({ nodes: [question] })}</questions></theme></themes></round></rounds></package>`;
  const [read] = parsePackage(xml).rounds[0]?.themes[0]?.questions ?? [];
  if (!read) throw new Error('the game read no question');
  return read;
}
