import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { PackParseError } from '../parse.ts';

/** An attribute as written: its value still escaped (`&amp;`), never decoded, so writing
 *  it back changes nothing. */
export interface XmlAttribute {
  name: string;
  value: string;
}

export interface XmlElement {
  kind: 'element';
  name: string;
  attributes: XmlAttribute[];
  children: XmlNode[];
}

/** Text as written, entities and all. */
export interface XmlText {
  kind: 'text';
  raw: string;
}

export interface XmlComment {
  kind: 'comment';
  raw: string;
}

export interface XmlCData {
  kind: 'cdata';
  raw: string;
}

/** `<?xml version="1.0"?>` and its like. */
export interface XmlInstruction {
  kind: 'instruction';
  name: string;
  attributes: XmlAttribute[];
}

export type XmlNode = XmlElement | XmlText | XmlComment | XmlCData | XmlInstruction;

/** A whole `content.xml`, every node in order: the declaration, the root element, and
 *  whatever lies between and around them. */
export interface XmlDocument {
  nodes: XmlNode[];
}

/** The parser's own shape for one node, in its order-keeping mode: `{ tag: children }`,
 *  with the attributes beside it under `:@`. */
type ParsedNode = Record<string, unknown>;

const ATTRIBUTES_KEY = ':@';
const TEXT_KEY = '#text';
const COMMENT_KEY = '#comment';
const CDATA_KEY = '#cdata';

// Nothing decoded, nothing trimmed, nothing coerced: the tree holds what was written.
const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: false,
  processEntities: false,
  commentPropName: COMMENT_KEY,
  cdataPropName: CDATA_KEY,
  ignorePiTags: false,
});

function attributesOf(parsed: ParsedNode): XmlAttribute[] {
  const written = parsed[ATTRIBUTES_KEY];
  if (typeof written !== 'object' || written === null) return [];
  return Object.entries(written).map(([name, value]) => ({ name, value: String(value) }));
}

/** A comment's or a CDATA section's text, which the parser wraps as a one-text child. */
function wrappedText(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .map((part: ParsedNode) => (typeof part[TEXT_KEY] === 'string' ? part[TEXT_KEY] : ''))
    .join('');
}

function nodeOf(parsed: ParsedNode): XmlNode | null {
  if (TEXT_KEY in parsed) return { kind: 'text', raw: String(parsed[TEXT_KEY]) };
  if (COMMENT_KEY in parsed) return { kind: 'comment', raw: wrappedText(parsed[COMMENT_KEY]) };
  if (CDATA_KEY in parsed) return { kind: 'cdata', raw: wrappedText(parsed[CDATA_KEY]) };

  const name = Object.keys(parsed).find((key) => key !== ATTRIBUTES_KEY);
  if (name === undefined) return null;
  if (name.startsWith('?')) {
    return { kind: 'instruction', name: name.slice(1), attributes: attributesOf(parsed) };
  }
  return {
    kind: 'element',
    name,
    attributes: attributesOf(parsed),
    children: nodesOf(parsed[name]),
  };
}

function nodesOf(parsed: unknown): XmlNode[] {
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((entry: ParsedNode) => {
    const node = nodeOf(entry);
    return node ? [node] : [];
  });
}

/** Reads a document into a tree that keeps everything: order, comments, CDATA, unknown
 *  elements, attributes' order and escaping. Only XML's own line-ending rule applies. */
export function parseXml(source: string): XmlDocument {
  const valid = XMLValidator.validate(source);
  if (valid !== true) {
    const { msg, line } = valid.err;
    throw new PackParseError(`content.xml is not well-formed: ${msg} (line ${line})`);
  }
  return { nodes: nodesOf(parser.parse(source)) };
}

/** The document's one top-level element: `<package>` in a pack. */
export function rootOf(document: XmlDocument): XmlElement {
  const root = document.nodes.find((node) => node.kind === 'element');
  if (!root) throw new PackParseError('content.xml has no element in it');
  return root;
}

function attributesText(attributes: readonly XmlAttribute[]): string {
  return attributes
    .map(({ name, value }) => {
      // A raw value can only hold a double quote if it was written in single quotes.
      const quote = value.includes('"') ? "'" : '"';
      return ` ${name}=${quote}${value}${quote}`;
    })
    .join('');
}

function serializeNode(node: XmlNode): string {
  switch (node.kind) {
    case 'text':
      return node.raw;
    case 'comment':
      return `<!--${node.raw}-->`;
    case 'cdata':
      return `<![CDATA[${node.raw}]]>`;
    case 'instruction':
      return `<?${node.name}${attributesText(node.attributes)}?>`;
    case 'element': {
      const open = `<${node.name}${attributesText(node.attributes)}`;
      if (node.children.length === 0) return `${open} />`;
      return `${open}>${node.children.map(serializeNode).join('')}</${node.name}>`;
    }
  }
}

/** Writes a tree back as XML. Whatever was read comes back the same once read again. */
export function serializeXml(document: XmlDocument): string {
  return document.nodes.map(serializeNode).join('');
}
