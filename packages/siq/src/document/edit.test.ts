import { describe, expect, it } from 'vitest';
import {
  attributeValue,
  childElement,
  childElements,
  textOf,
  withAttribute,
  withRoot,
} from './edit.ts';
import { parseXml, rootOf, serializeXml } from './xmlTree.ts';

const PACK =
  '<?xml version="1.0"?><package name="Tom &amp; Jerry" version="5"><info /><rounds><round name="1" /><round name="2" /></rounds><title>A &lt; B<![CDATA[ & raw]]></title></package>';

describe('attributeValue', () => {
  it('reads an attribute as plain text', () => {
    const root = rootOf(parseXml(PACK));

    expect(attributeValue(root, 'name')).toBe('Tom & Jerry');
  });

  it('is undefined for an attribute that is not there', () => {
    expect(attributeValue(rootOf(parseXml(PACK)), 'date')).toBeUndefined();
  });
});

describe('withAttribute', () => {
  it('changes an attribute in place, escaped, leaving the old element alone', () => {
    const root = rootOf(parseXml(PACK));

    const renamed = withAttribute(root, 'name', 'Tom "&" Jerry');

    expect(renamed.attributes[0]).toEqual({ name: 'name', value: 'Tom &quot;&amp;&quot; Jerry' });
    expect(renamed.attributes[1]).toEqual({ name: 'version', value: '5' });
    expect(attributeValue(root, 'name')).toBe('Tom & Jerry');
  });

  it('adds an attribute at the end when it is not there', () => {
    const root = rootOf(parseXml(PACK));

    const dated = withAttribute(root, 'date', '08.10.2026');

    expect(dated.attributes.at(-1)).toEqual({ name: 'date', value: '08.10.2026' });
  });
});

describe('childElements and childElement', () => {
  it('finds child elements by name, in order', () => {
    const rounds = childElement(rootOf(parseXml(PACK)), 'rounds');
    if (!rounds) throw new Error('no rounds');

    const names = childElements(rounds, 'round').map((round) => attributeValue(round, 'name'));

    expect(names).toEqual(['1', '2']);
  });

  it('is undefined when there is no such child', () => {
    expect(childElement(rootOf(parseXml(PACK)), 'tags')).toBeUndefined();
  });
});

describe('textOf', () => {
  it('reads text decoded and CDATA as it is', () => {
    const title = childElement(rootOf(parseXml(PACK)), 'title');
    if (!title) throw new Error('no title');

    expect(textOf(title)).toBe('A < B & raw');
  });
});

describe('withRoot', () => {
  it('puts a changed root into a new document, the rest untouched', () => {
    const document = parseXml(PACK);
    const renamed = withAttribute(rootOf(document), 'name', 'New');

    const changed = withRoot(document, renamed);

    expect(changed).not.toBe(document);
    expect(changed.nodes[0]).toBe(document.nodes[0]);
    expect(serializeXml(changed)).toContain('<package name="New" version="5">');
  });
});
