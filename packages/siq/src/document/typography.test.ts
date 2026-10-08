import { describe, expect, it } from 'vitest';
import { infoOf } from './info.ts';
import { questionSettings } from './question.ts';
import { itemAt } from './structure.ts';
import { clearPoints, growFirstLetter, wikify, withTypography } from './typography.ts';
import { parseXml, serializeXml } from './xmlTree.ts';

describe('wikify, SIQuester’s rules', () => {
  it('makes a spaced hyphen a dash and three dots an ellipsis', () => {
    expect(wikify('one - two... three')).toBe('one — two… three');
  });

  it('turns straight quotes into «»', () => {
    expect(wikify('He said "yes", then "no"')).toBe('He said «yes», then «no»');
  });

  it('leaves a hyphen inside a word, and trims', () => {
    expect(wikify('  well-known  ')).toBe('well-known');
  });
});

describe('growFirstLetter and clearPoints', () => {
  it('capitalises the first letter, past any marks', () => {
    expect(growFirstLetter('(оксана)')).toBe('(Оксана)');
  });

  it('leaves a web address as it is', () => {
    expect(growFirstLetter('https://example.com/a')).toBe('https://example.com/a');
  });

  it('drops trailing dots and spaces', () => {
    expect(clearPoints('Note... ')).toBe('Note');
  });
});

const PACK = `<package name="pack - name" version="5"><info><authors><author>ivan "the" author</author></authors><comments>A note...</comments></info><rounds><round name="round - one"><themes><theme name="Theme - one"><questions><question price="100"><params><param name="question" type="content"><item>Who said "hi"...</item><item type="image" isRef="True">a - b.png</item></param></params><right><answer>"Me"</answer></right><wrong><answer>you - not</answer></wrong></question></questions></theme></themes></round></rounds></package>`;

describe('withTypography', () => {
  it('fixes theme names, question texts, answers and info, as SIQuester does', () => {
    const fixed = withTypography(parseXml(PACK));

    const xml = serializeXml(fixed);
    const question = itemAt(fixed, [0, 0, 0]);
    expect(xml).toContain('<theme name="Theme — one">');
    expect(xml).toContain('<item>Who said «hi»…</item>');
    expect(question && questionSettings(question).right).toEqual(['«Me»']);
    expect(question && questionSettings(question).wrong).toEqual(['you — not']);
    const pack = itemAt(fixed, []);
    expect(pack && infoOf(pack)).toEqual({
      authors: ['Ivan «the» author'],
      sources: [],
      comments: 'A note…',
    });
  });

  it('leaves round and pack names, and file names, alone', () => {
    const xml = serializeXml(withTypography(parseXml(PACK)));

    expect(xml).toContain('name="pack - name"');
    expect(xml).toContain('<round name="round - one">');
    expect(xml).toContain('>a - b.png<');
  });

  it('gives back the same document when there is nothing to fix', () => {
    const document = parseXml(serializeXml(withTypography(parseXml(PACK))));

    expect(withTypography(document)).toBe(document);
  });
});
