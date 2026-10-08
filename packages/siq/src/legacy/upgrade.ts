import { asNode, asNodes, attribute, type Node } from '../xmlNode.ts';
import { contentOfScenario } from './content.ts';
import { typeOf } from './questionType.ts';

/** An old pack's way of saying a question has no price at all. */
const NO_PRICE = '-1';

/** A question written the old way: its type as a `<type>` element, its content as a
 *  `<scenario>` of atoms. A question already in today's shape is neither. */
function isLegacy(question: Node): boolean {
  return question.scenario !== undefined || asNode(question.type) !== undefined;
}

function contentParam(name: string, items: Node[]): Node {
  return { '@name': name, '@type': 'content', item: items };
}

/** A converted question's parts in the order SIGame's schema has them — its attributes
 *  first, then `info, params, right, wrong` — so the editor's saved pack stays valid
 *  (D-114). Anything else it carried follows, untouched. */
function inSchemaOrder(kept: Node, typeName: string, params: Node): Node {
  const { info, right, wrong, ...rest } = kept;
  return {
    ...rest,
    ...(typeName === '' ? {} : { '@type': typeName }),
    ...(info === undefined ? {} : { info }),
    params,
    ...(right === undefined ? {} : { right }),
    ...(wrong === undefined ? {} : { wrong }),
  };
}

/** One old question in today's shape: `@type`, and `params` holding its content, its
 *  answer's content, and its type's own params. Its price, info and answers stay as they
 *  are — the old format already writes them today's way. */
function upgradeQuestion(question: Node): Node {
  if (!isLegacy(question)) return question;
  const { scenario: _scenario, type: oldType, ...kept } = question;
  // A question with no price is a plain one with nothing in it, as SIGame has it.
  if (attribute(question, 'price') === NO_PRICE) {
    return inSchemaOrder(kept, '', { param: [contentParam('question', [])] });
  }
  const type = typeOf(asNode(oldType));
  // A cat that asks nothing carries no content: SIGame drops it rather than convert it.
  const content =
    type.name === 'secretNoQuestion'
      ? { question: [], answer: [] }
      : contentOfScenario(question.scenario);

  return inSchemaOrder(kept, type.name, {
    param: [
      contentParam('question', content.question),
      ...(content.answer.length > 0 ? [contentParam('answer', content.answer)] : []),
      ...type.params,
    ],
  });
}

function eachQuestion(pack: Node, change: (question: Node) => Node): Node {
  const rounds = asNodes(asNode(pack.rounds)?.round).map((round) => ({
    ...round,
    themes: {
      theme: asNodes(asNode(round.themes)?.theme).map((theme) => ({
        ...theme,
        questions: { question: asNodes(asNode(theme.questions)?.question).map(change) },
      })),
    },
  }));
  return { ...pack, rounds: { round: rounds } };
}

/** An old pack (format below 5) in today's shape, the way SIGame's own reader converts
 *  it on load (`Question.Upgrade`): the reader past this point only ever sees the current
 *  format (D-104). Questions already in today's shape pass through untouched. */
export function upgradeLegacyPack(pack: Node): Node {
  return eachQuestion(pack, upgradeQuestion);
}
