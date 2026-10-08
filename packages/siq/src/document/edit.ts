import { decodeXml, encodeAttribute } from './text.ts';
import { rootOf, type XmlDocument, type XmlElement } from './xmlTree.ts';

/** An attribute as plain text, or undefined when the element doesn't have it. */
export function attributeValue(element: XmlElement, name: string): string | undefined {
  const found = element.attributes.find((attribute) => attribute.name === name);
  return found === undefined ? undefined : decodeXml(found.value);
}

/** The element with an attribute set to `value`: where it was, or added at the end. A new
 *  element; the editor never changes one in place, which is what undo stands on (D-113). */
export function withAttribute(element: XmlElement, name: string, value: string): XmlElement {
  const written = { name, value: encodeAttribute(value) };
  const exists = element.attributes.some((attribute) => attribute.name === name);
  return {
    ...element,
    attributes: exists
      ? element.attributes.map((attribute) => (attribute.name === name ? written : attribute))
      : [...element.attributes, written],
  };
}

export function childElements(element: XmlElement, name: string): XmlElement[] {
  return element.children.filter(
    (node): node is XmlElement => node.kind === 'element' && node.name === name,
  );
}

export function childElement(element: XmlElement, name: string): XmlElement | undefined {
  return childElements(element, name)[0];
}

/** An element's text as plain text: escaped text decoded, CDATA as it is. */
export function textOf(element: XmlElement): string {
  return element.children
    .map((node) => {
      if (node.kind === 'text') return decodeXml(node.raw);
      if (node.kind === 'cdata') return node.raw;
      return '';
    })
    .join('');
}

/** The document with its root element replaced. */
export function withRoot(document: XmlDocument, root: XmlElement): XmlDocument {
  const current = rootOf(document);
  return { nodes: document.nodes.map((node) => (node === current ? root : node)) };
}
