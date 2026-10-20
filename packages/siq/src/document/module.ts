import {
  MODULE_ATTRIBUTE,
  MODULE_CONTENT_ELEMENT,
  MODULE_SETTINGS_ELEMENT,
  SVOYAK_NAMESPACE,
  SVOYAK_PREFIX,
} from '../svoyak.ts';
import { elementOf, withPart } from './children.ts';
import { attributeValue, childElement, textOf, withAttribute, withRoot } from './edit.ts';
import { withOptionalAttribute } from './info.ts';
import { type ItemPath, itemAt, updateItem } from './structure.ts';
import { encodeText } from './text.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

// A module cell in the pack's XML (D-153): `<question svoyak:module="<id>@<version>">` with
// its content and settings as JSON in `<svoyak:content>` and `<svoyak:settings>`. The module's
// files sit in the pack under `modules/<id>@<version>/`.

const NAMESPACE_DECLARATION = `xmlns:${SVOYAK_PREFIX}`;

/** A module cell as the editor works with it. */
export interface ModuleCellSettings {
  ref: string;
  content: unknown;
  settings: unknown;
}

function jsonIn(question: XmlElement, name: string): unknown {
  const holder = childElement(question, name);
  if (!holder) return {};
  try {
    return JSON.parse(textOf(holder));
  } catch {
    return {};
  }
}

/** The question's module cell; null for a question no module plays. */
export function moduleCellOf(question: XmlElement): ModuleCellSettings | null {
  const ref = attributeValue(question, MODULE_ATTRIBUTE);
  if (!ref) return null;
  return {
    ref,
    content: jsonIn(question, MODULE_CONTENT_ELEMENT),
    settings: jsonIn(question, MODULE_SETTINGS_ELEMENT),
  };
}

function jsonElement(name: string, value: unknown): XmlElement {
  return elementOf(`<${name}>${encodeText(JSON.stringify(value))}</${name}>`);
}

/** The pack with the question at `path` played by a module — or by none (`null`), its module's
 *  attribute and JSON gone. Setting one declares our namespace on the pack, once. */
export function withModuleCell(
  document: XmlDocument,
  path: ItemPath,
  cell: ModuleCellSettings | null,
): XmlDocument {
  if (!itemAt(document, path) || path.length !== 3) return document;
  const changed = updateItem(document, path, (question) => {
    const marked = withOptionalAttribute(question, MODULE_ATTRIBUTE, cell?.ref ?? '');
    const content = cell ? jsonElement(MODULE_CONTENT_ELEMENT, cell.content) : null;
    const settings = cell ? jsonElement(MODULE_SETTINGS_ELEMENT, cell.settings) : null;
    return withPart(
      withPart(marked, MODULE_CONTENT_ELEMENT, content),
      MODULE_SETTINGS_ELEMENT,
      settings,
    );
  });
  const root = rootOf(changed);
  if (!cell || attributeValue(root, NAMESPACE_DECLARATION) !== undefined) return changed;
  return withRoot(changed, withAttribute(root, NAMESPACE_DECLARATION, SVOYAK_NAMESPACE));
}

/** Every module the pack's cells use, by `<id>@<version>`, each once. */
export function modulesUsed(document: XmlDocument): string[] {
  const refs = new Set<string>();
  const visit = (element: XmlElement) => {
    if (element.name === 'question') {
      const ref = attributeValue(element, MODULE_ATTRIBUTE);
      if (ref) refs.add(ref);
      return;
    }
    for (const child of element.children) if (child.kind === 'element') visit(child);
  };
  visit(rootOf(document));
  return [...refs];
}

/** The pack as a plain `.siq` (D-153): every module cell gone — a module is a question type,
 *  and a pack without that type simply hasn't got those questions. */
export function withoutModuleCells(document: XmlDocument): XmlDocument {
  const strip = (element: XmlElement): XmlElement => ({
    ...element,
    children: element.children
      .filter(
        (child) =>
          child.kind !== 'element' ||
          child.name !== 'question' ||
          attributeValue(child, MODULE_ATTRIBUTE) === undefined,
      )
      .map((child) => (child.kind === 'element' ? strip(child) : child)),
  });
  return withRoot(document, strip(rootOf(document)));
}
