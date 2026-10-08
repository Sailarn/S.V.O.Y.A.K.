import { elementOf, emptyElement, insertChild, removeChild, withChild } from './children.ts';
import { attributeValue, childElement, childElements, textOf } from './edit.ts';
import { encodeAttribute, encodeText } from './text.ts';
import type { XmlElement } from './xmlTree.ts';

/** A question's params, the parts of it that are not text: its type's settings, how it is
 *  answered, its content. Shared by the question's and the content's edits; not part of the
 *  package's own surface. */

export function paramOf(question: XmlElement, name: string): XmlElement | undefined {
  const params = childElement(question, 'params');
  return (
    params && childElements(params, 'param').find((param) => attributeValue(param, 'name') === name)
  );
}

export function paramText(question: XmlElement, name: string): string | undefined {
  const param = paramOf(question, name);
  return param && textOf(param);
}

export function textParam(name: string, value: string): XmlElement {
  return elementOf(`<param name="${encodeAttribute(name)}">${encodeText(value)}</param>`);
}

/** The question with a param set, added, or removed (`null`). Params go before the
 *  answers, as SIGame's schema orders a question. */
export function withParam(
  question: XmlElement,
  name: string,
  param: XmlElement | null,
): XmlElement {
  const params = childElement(question, 'params');
  const existing = params && paramOf(question, name);
  if (params && existing) {
    return withChild(
      question,
      params,
      param ? withChild(params, existing, param) : removeChild(params, existing),
    );
  }
  if (!param) return question;
  if (params) return withChild(question, params, insertChild(params, param));
  const answers = childElement(question, 'right') ?? childElement(question, 'wrong');
  return insertChild(question, insertChild(emptyElement('params'), param), answers);
}
