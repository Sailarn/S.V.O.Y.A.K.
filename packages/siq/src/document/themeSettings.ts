import {
  SEQUENTIAL_ORDER,
  SVOYAK_NAMESPACE,
  SVOYAK_PREFIX,
  THEME_ORDER_ATTRIBUTE,
  THEME_QUESTION_ATTRIBUTE,
} from '../svoyak.ts';
import { attributeValue, withAttribute, withRoot } from './edit.ts';
import { withOptionalAttribute } from './info.ts';
import { type ItemPath, itemAt, updateItem } from './structure.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

const NAMESPACE_DECLARATION = `xmlns:${SVOYAK_PREFIX}`;

/** The pack with one of our own attributes on the theme at `path` — set, or gone when
 *  `value` is empty. Setting one declares our namespace on the pack, once; clearing leaves
 *  the declaration, which SIGame skips. */
function withThemeAttribute(
  document: XmlDocument,
  path: ItemPath,
  name: string,
  value: string,
): XmlDocument {
  const theme = itemAt(document, path);
  if (!theme || path.length !== 2 || (attributeValue(theme, name) ?? '') === value.trim()) {
    return document;
  }
  const changed = updateItem(document, path, (element) =>
    withOptionalAttribute(element, name, value),
  );
  const root = rootOf(changed);
  if (value.trim() === '' || attributeValue(root, NAMESPACE_DECLARATION) !== undefined) {
    return changed;
  }
  return withRoot(changed, withAttribute(root, NAMESPACE_DECLARATION, SVOYAK_NAMESPACE));
}

export function isSequentialTheme(theme: XmlElement): boolean {
  return attributeValue(theme, THEME_ORDER_ATTRIBUTE) === SEQUENTIAL_ORDER;
}

/** The pack with the theme at `path` played in order, or not (D-128). */
export function withSequentialTheme(
  document: XmlDocument,
  path: ItemPath,
  sequential: boolean,
): XmlDocument {
  return withThemeAttribute(
    document,
    path,
    THEME_ORDER_ATTRIBUTE,
    sequential ? SEQUENTIAL_ORDER : '',
  );
}

/** The theme's question, put before its questions that have only media (D-129); '' for none. */
export function themeQuestionOf(theme: XmlElement): string {
  return attributeValue(theme, THEME_QUESTION_ATTRIBUTE) ?? '';
}

export function withThemeQuestion(
  document: XmlDocument,
  path: ItemPath,
  line: string,
): XmlDocument {
  return withThemeAttribute(document, path, THEME_QUESTION_ATTRIBUTE, line);
}
