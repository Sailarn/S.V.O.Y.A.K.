import { describe, expect, it } from 'vitest';
import { attributeValue, childElement } from './edit.ts';
import { newQuestion } from './factories.ts';
import { EVERYTHING_XML } from './fixtures/everything.ts';
import {
  infoOf,
  sharedRecords,
  tagsOf,
  withInfo,
  withOptionalAttribute,
  withTags,
} from './info.ts';
import { itemAt } from './structure.ts';
import { parseXml, rootOf, serializeXml, type XmlElement } from './xmlTree.ts';

const EMPTY_INFO = { authors: [], sources: [], comments: '' };

function elementNames(element: XmlElement): string[] {
  return element.children.flatMap((child) => (child.kind === 'element' ? [child.name] : []));
}

describe('infoOf', () => {
  it('reads authors, sources and comments as plain text', () => {
    const info = infoOf(rootOf(parseXml(EVERYTHING_XML)));

    expect(info).toEqual({
      authors: ['@a1', 'Plain author'],
      sources: ['@s1'],
      comments: 'A pack <for tests>.',
    });
  });

  it('reads nothing from an element without info', () => {
    expect(infoOf(newQuestion(100))).toEqual(EMPTY_INFO);
  });
});

describe('withInfo', () => {
  it('writes what it is given, and reads back the same', () => {
    const info = { authors: ['Тарас & co'], sources: ['A <book>'], comments: 'Line one\nline two' };

    const written = withInfo(newQuestion(100), info);

    expect(infoOf(written)).toEqual(info);
  });

  it('keeps what else the info holds', () => {
    const question = itemAt(parseXml(EVERYTHING_XML), [0, 0, 0]);
    if (!question) throw new Error('no question');

    const written = withInfo(question, { ...infoOf(question), sources: [] });

    const info = childElement(written, 'info');
    expect(info && elementNames(info)).toEqual(['showmanComments']);
  });

  it('drops the info altogether once it says nothing', () => {
    const question = withInfo(newQuestion(100), { ...EMPTY_INFO, comments: 'Note' });

    const cleared = withInfo(question, EMPTY_INFO);

    expect(childElement(cleared, 'info')).toBeUndefined();
  });

  it('puts a question’s info first, as SIGame’s schema orders a question', () => {
    const written = withInfo(newQuestion(100), { ...EMPTY_INFO, authors: ['A'] });

    expect(elementNames(written)).toEqual(['info', 'params', 'right']);
  });
});

describe('tags', () => {
  it('reads and writes the pack’s tags', () => {
    const document = parseXml(EVERYTHING_XML);

    const retagged = withTags(rootOf(document), ['History', 'Кіно']);

    expect(tagsOf(rootOf(document))).toEqual(['General', 'Тест']);
    expect(tagsOf(retagged)).toEqual(['History', 'Кіно']);
  });

  it('removes the tags element when there are none', () => {
    const root = rootOf(parseXml(EVERYTHING_XML));

    expect(childElement(withTags(root, []), 'tags')).toBeUndefined();
  });
});

describe('withOptionalAttribute', () => {
  it('sets a value, and removes the attribute for an empty one', () => {
    const root = rootOf(parseXml(EVERYTHING_XML));

    const set = withOptionalAttribute(root, 'publisher', 'Someone');
    const cleared = withOptionalAttribute(root, 'publisher', '');

    expect(attributeValue(set, 'publisher')).toBe('Someone');
    expect(attributeValue(cleared, 'publisher')).toBeUndefined();
    expect(serializeXml({ nodes: [cleared] })).not.toContain('publisher=');
  });
});

describe('sharedRecords', () => {
  it('reads the pack’s shared authors and sources, by id', () => {
    expect(sharedRecords(parseXml(EVERYTHING_XML))).toEqual({
      authors: [{ id: 'a1', text: 'Ivan Petrovych Example, Ukraine, Kyiv' }],
      sources: [{ id: 's1', text: 'Some author, A book, 2001, A publisher, Lviv' }],
    });
  });

  it('is empty for a pack without them', () => {
    expect(sharedRecords(parseXml('<package name="P" version="5" />'))).toEqual({
      authors: [],
      sources: [],
    });
  });
});
