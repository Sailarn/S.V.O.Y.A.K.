import { SIQ_NAMESPACE } from '../legacy/upgradeXml.ts';
import { SUPPORTED_FORMAT } from '../parse.ts';
import { withChild } from './children.ts';
import { childElement, withAttribute } from './edit.ts';
import { FINAL_ROUND_TYPE } from './outline.ts';
import { encodeAttribute, encodeText } from './text.ts';
import { parseXml, rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

/** SIQuester's "Classic" new pack, which is SIGame's standard game (D-119). */
export const STANDARD_SHAPE = {
  rounds: 3,
  themes: 6,
  questions: 5,
  basePrice: 100,
  finalThemes: 7,
} as const;

/** What a new pack is called and carries; the words come from the app's language. */
export interface NewPackDetails {
  pack: string;
  round: (number: number) => string;
  final: string;
  author: string;
  language: string;
  /** SIGame's own form, `dd.mm.yyyy`. */
  date: string;
  id: string;
}

const INDENT = '  ';

/** SIQuester's empty question: one empty text to ask, one empty right answer. */
function questionXml(price: number): string {
  return `<question price="${price}"><params><param name="question" type="content"><item /></param></params><right><answer /></right></question>`;
}

function elementOf(xml: string): XmlElement {
  return rootOf(parseXml(xml));
}

export function newQuestion(price: number): XmlElement {
  return elementOf(questionXml(price));
}

export function newTheme(name: string, prices: readonly number[]): XmlElement {
  return elementOf(
    `<theme name="${encodeAttribute(name)}"><questions>${prices.map(questionXml).join('')}</questions></theme>`,
  );
}

export function newRound(name: string, final: boolean): XmlElement {
  return elementOf(
    `<round name="${encodeAttribute(name)}"${final ? ` type="${FINAL_ROUND_TYPE}"` : ''} />`,
  );
}

/** The price SIQuester gives a question added to a theme: one step past the last, double
 *  a lone price, else 100 — or 0 in a final round. */
export function nextPrice(prices: readonly number[], final: boolean): number {
  const [first, second] = prices;
  const last = prices.at(-1);
  if (first !== undefined && second !== undefined && last !== undefined) {
    return Math.max(0, last + second - first);
  }
  if (first !== undefined) return first * 2;
  return final ? 0 : STANDARD_SHAPE.basePrice;
}

/** Lines of XML at a depth, so a new pack reads well as text. */
function lines(depth: number, ...content: string[]): string[] {
  return content.map((line) => `${INDENT.repeat(depth)}${line}`);
}

function themeLines(depth: number, prices: readonly number[]): string[] {
  return [
    ...lines(depth, '<theme name="">', `${INDENT}<questions>`),
    ...prices.flatMap((price) =>
      lines(
        depth + 2,
        `<question price="${price}">`,
        `${INDENT}<params>`,
        `${INDENT}${INDENT}<param name="question" type="content">`,
        `${INDENT}${INDENT}${INDENT}<item />`,
        `${INDENT}${INDENT}</param>`,
        `${INDENT}</params>`,
        `${INDENT}<right>`,
        `${INDENT}${INDENT}<answer />`,
        `${INDENT}</right>`,
        '</question>',
      ),
    ),
    ...lines(depth, `${INDENT}</questions>`, '</theme>'),
  ];
}

function roundLines(
  name: string,
  final: boolean,
  themes: readonly (readonly number[])[],
): string[] {
  return [
    ...lines(
      2,
      `<round name="${encodeAttribute(name)}"${final ? ` type="${FINAL_ROUND_TYPE}"` : ''}>`,
    ),
    ...lines(3, '<themes>'),
    ...themes.flatMap((prices) => themeLines(4, prices)),
    ...lines(3, '</themes>'),
    ...lines(2, '</round>'),
  ];
}

/** A new pack in SIGame's standard shape, every question empty (D-119). */
export function newPack(details: NewPackDetails): XmlDocument {
  const { rounds, themes, questions, basePrice, finalThemes } = STANDARD_SHAPE;
  const standardRounds = Array.from({ length: rounds }, (_, round) =>
    roundLines(
      details.round(round + 1),
      false,
      Array.from({ length: themes }, () =>
        Array.from(
          { length: questions },
          (_, question) => basePrice * (round + 1) * (question + 1),
        ),
      ),
    ),
  );
  const final = roundLines(
    details.final,
    true,
    Array.from({ length: finalThemes }, () => [0]),
  );
  const attributes = [
    ['name', details.pack],
    ['version', String(SUPPORTED_FORMAT)],
    ['id', details.id],
    ['date', details.date],
    ['language', details.language],
    ['xmlns', SIQ_NAMESPACE],
  ]
    .map(([name, value]) => ` ${name}="${encodeAttribute(value ?? '')}"`)
    .join('');

  return parseXml(
    [
      '<?xml version="1.0" encoding="utf-8"?>',
      `<package${attributes}>`,
      ...lines(1, '<info>', `${INDENT}<authors>`),
      ...lines(3, `<author>${encodeText(details.author)}</author>`),
      ...lines(1, `${INDENT}</authors>`, '</info>', '<rounds>'),
      ...standardRounds.flat(),
      ...final,
      ...lines(1, '</rounds>'),
      '</package>',
    ].join('\n'),
  );
}

/** The element with each of its `name` children changed by position. */
function withEachChild(
  parent: XmlElement,
  container: string,
  name: string,
  change: (child: XmlElement, position: number) => XmlElement,
): XmlElement {
  const holder = childElement(parent, container);
  if (!holder) return parent;
  let position = 0;
  const children = holder.children.map((child) => {
    if (child.kind !== 'element' || child.name !== name) return child;
    const changed = change(child, position);
    position += 1;
    return changed;
  });
  return withChild(parent, holder, { ...holder, children });
}

/** A theme's questions priced base, base + step, base + 2 × step, … */
export function withThemePrices(theme: XmlElement, base: number, step: number): XmlElement {
  return withEachChild(theme, 'questions', 'question', (question, position) =>
    withAttribute(question, 'price', String(base + step * position)),
  );
}

/** Every theme of a round priced the same way. */
export function withRoundPrices(round: XmlElement, base: number, step: number): XmlElement {
  return withEachChild(round, 'themes', 'theme', (theme) => withThemePrices(theme, base, step));
}
