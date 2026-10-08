import { describe, expect, it } from 'vitest';
import { PackParseError } from '../parse.ts';
import { EVERYTHING_XML } from './fixtures/everything.ts';
import { parseXml, rootOf, serializeXml } from './xmlTree.ts';

describe('parseXml and serializeXml', () => {
  it('writes back exactly what it read, in its own style', () => {
    const source =
      '<?xml version="1.0" encoding="utf-8"?>\n<!-- a note --><package b="2" a="1">' +
      '<x /><t>a &lt; b &amp; c</t><![CDATA[<raw>]]><!-- inside --><y k="v">text</y>\n</package>';

    const written = serializeXml(parseXml(source));

    expect(written).toBe(source);
  });

  it('keeps attributes in their written order, values still escaped', () => {
    const document = parseXml('<p z="1" a="&quot;q&quot;" m="3" />');

    expect(rootOf(document).attributes).toEqual([
      { name: 'z', value: '1' },
      { name: 'a', value: '&quot;q&quot;' },
      { name: 'm', value: '3' },
    ]);
  });

  it('keeps sibling elements of different names in their order', () => {
    const document = parseXml('<p><b /><a /><b /></p>');

    const names = rootOf(document).children.map((node) =>
      node.kind === 'element' ? node.name : node.kind,
    );

    expect(names).toEqual(['b', 'a', 'b']);
  });

  it('writes a value holding a double quote in single quotes', () => {
    const source = `<p a='say "hi"' />`;

    const written = serializeXml(parseXml(source));

    expect(written).toBe(source);
  });

  it('reads Windows line endings as XML does, as \\n', () => {
    const document = parseXml('<p>one\r\ntwo</p>');

    expect(rootOf(document).children).toEqual([{ kind: 'text', raw: 'one\ntwo' }]);
  });

  it('reads an empty element written either way as the same element', () => {
    const short = parseXml('<p><x /></p>');

    const long = parseXml('<p><x></x></p>');

    expect(long).toEqual(short);
  });

  it('keeps no whitespace outside the root element, which XML ignores', () => {
    const written = serializeXml(parseXml('<!-- c -->\n<p>\n  <x />\n</p>\n'));

    expect(written).toBe('<!-- c --><p>\n  <x />\n</p>');
  });

  it('refuses a document that is not well-formed', () => {
    expect(() => parseXml('<p><x></p>')).toThrow(PackParseError);
  });

  it('refuses a document with no element', () => {
    expect(() => rootOf(parseXml('<!-- nothing -->'))).toThrow(PackParseError);
  });
});

describe('a pack using every part of the format', () => {
  it('comes back byte for byte', () => {
    const written = serializeXml(parseXml(EVERYTHING_XML));

    expect(written).toBe(EVERYTHING_XML);
  });

  it('reads back as the same tree', () => {
    const document = parseXml(EVERYTHING_XML);

    const again = parseXml(serializeXml(document));

    expect(again).toEqual(document);
  });
});
