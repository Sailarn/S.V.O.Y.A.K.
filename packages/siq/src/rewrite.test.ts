import { describe, expect, it } from 'vitest';
import { parsePackage } from './parse.ts';
import { externalMedia } from './report.ts';
import { fingerprintSource, rewriteUrlsToFiles } from './rewrite.ts';
import { SAMPLE_PACK_XML } from './testing/fixture.ts';

const pack = parsePackage(SAMPLE_PACK_XML);
const url = 'https://example.com/from-the-internet.jpg';

describe('rewriteUrlsToFiles', () => {
  it('turns a link into a file the pack carries', () => {
    const rewritten = rewriteUrlsToFiles(SAMPLE_PACK_XML, [{ url, fileName: 'fetched-1.jpg' }]);

    const after = parsePackage(rewritten);
    expect(externalMedia(after)).toEqual([]);
    expect(
      after.rounds[0]?.themes[0]?.questions[4]?.prompt.map((item) => [item.source, item.value]),
    ).toEqual([
      ['inline', 'Everyone answers this one.'],
      ['pack', 'fetched-1.jpg'],
    ]);
  });

  it('leaves everything else exactly as it was', () => {
    const rewritten = rewriteUrlsToFiles(SAMPLE_PACK_XML, [{ url, fileName: 'fetched-1.jpg' }]);

    const after = parsePackage(rewritten);
    expect(after.name).toBe(pack.name);
    expect(after.files).toEqual(pack.files);
    expect(fingerprintSource(after)).toBe(fingerprintSource(pack));
  });

  it('keeps a theme played in order, when a link is pulled into the pack', () => {
    const marked = SAMPLE_PACK_XML.replace(
      '<theme name="Cinema">',
      '<theme svoyak:order="sequential" name="Cinema">',
    );

    const rewritten = rewriteUrlsToFiles(marked, [{ url, fileName: 'fetched-1.jpg' }]);

    expect(parsePackage(rewritten).rounds[0]?.themes[0]?.sequential).toBe(true);
  });

  it('does nothing when the pack has no links', () => {
    expect(rewriteUrlsToFiles(SAMPLE_PACK_XML, [])).toBe(SAMPLE_PACK_XML);
  });
});

describe('fingerprintSource', () => {
  it('ignores the pack id, the date and file names', () => {
    const reExported = SAMPLE_PACK_XML.replace(
      'id="11111111-2222-3333-4444-555555555555" date="01.09.2026"',
      'id="99999999-8888-7777-6666-555555555555" date="14.09.2026"',
    ).replace('i (1).jpg', 'renamed.jpg');

    expect(fingerprintSource(parsePackage(reExported))).toBe(fingerprintSource(pack));
  });

  it('changes when a question changes', () => {
    const edited = SAMPLE_PACK_XML.replace(
      '<answer>Inception</answer>',
      '<answer>Memento</answer>',
    );

    expect(fingerprintSource(parsePackage(edited))).not.toBe(fingerprintSource(pack));
  });

  it('changes when a theme is removed', () => {
    const shorter = SAMPLE_PACK_XML.replace(/<theme name="Music">[\s\S]*?<\/theme>/, '');

    expect(fingerprintSource(parsePackage(shorter))).not.toBe(fingerprintSource(pack));
  });
});
