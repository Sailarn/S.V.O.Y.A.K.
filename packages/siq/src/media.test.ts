import { describe, expect, it } from 'vitest';
import { mediaReferences, normaliseName, resolveMedia } from './media.ts';
import { parsePackage } from './parse.ts';
import { SAMPLE_ENTRIES, SAMPLE_PACK_XML } from './testing/fixture.ts';

const pack = parsePackage(SAMPLE_PACK_XML);

describe('normaliseName', () => {
  it('unescapes, lowercases and normalises', () => {
    expect(normaliseName('Images/i%20(1).jpg')).toBe('images/i (1).jpg');
    expect(normaliseName('Video/%D1%96.mp4')).toBe('video/і.mp4');
  });

  it('compares the two Unicode spellings of the same name as equal', () => {
    const decomposed = 'Images/й.jpg';
    const composed = 'Images/й.jpg';

    expect(normaliseName(decomposed)).toBe(normaliseName(composed));
  });

  it('leaves a name with a stray percent alone instead of throwing', () => {
    expect(normaliseName('Images/100%.jpg')).toBe('images/100%.jpg');
  });
});

describe('mediaReferences', () => {
  it('puts each reference in the folder its type implies', () => {
    expect(mediaReferences(pack).map((reference) => reference.path)).toEqual([
      'Images/i (1).jpg',
      'Audio/theme.mp3',
      'Video/відповідь.mp4',
      'Images/gone.jpg',
    ]);
  });
});

describe('resolveMedia', () => {
  const resolution = resolveMedia(pack, SAMPLE_ENTRIES);

  it('matches references to escaped archive entries', () => {
    expect(resolution.resolved.map((item) => item.entry)).toEqual([
      'Images/i%20(1).jpg',
      'Audio/theme.mp3',
      'Video/%D0%B2%D1%96%D0%B4%D0%BF%D0%BE%D0%B2%D1%96%D0%B4%D1%8C.mp4',
    ]);
  });

  it('reports what is referenced but not in the archive', () => {
    expect(resolution.missing.map((reference) => reference.path)).toEqual(['Images/gone.jpg']);
  });

  it('reports files no question uses', () => {
    expect(resolution.unused).toEqual(['Images/unused.png']);
  });

  it("does not call SIGame's own bookkeeping files unused", () => {
    const withMarkers = resolveMedia(pack, [...SAMPLE_ENTRIES, 'quality.marker']);

    expect(withMarkers.unused).toEqual(['Images/unused.png']);
  });
});
