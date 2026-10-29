import { describe, expect, it } from 'vitest';
import { parsePackage } from './parse.ts';
import { buildReport, hasWarnings, MAX_MEDIA_FILE_BYTES, SIZE_LIMITS } from './report.ts';
import { SAMPLE_ENTRIES, SAMPLE_PACK_XML } from './testing/fixture.ts';

const pack = parsePackage(SAMPLE_PACK_XML);

describe('buildReport', () => {
  it('names the media the pack expects but does not carry', () => {
    const report = buildReport(pack, SAMPLE_ENTRIES);

    expect(report.missing).toEqual([{ kind: 'image', path: 'Images/gone.jpg' }]);
  });

  it('names media that lives on another server', () => {
    const report = buildReport(pack, SAMPLE_ENTRIES);

    expect(report.external).toEqual([
      { kind: 'image', url: 'https://example.com/from-the-internet.jpg' },
    ]);
  });

  it('warns about files past the size limits', () => {
    const sizes = new Map([['Images/i%20(1).jpg', SIZE_LIMITS.image + 1]]);

    const report = buildReport(pack, SAMPLE_ENTRIES, sizes);

    expect(report.oversize).toEqual([
      {
        kind: 'image',
        entry: 'Images/i%20(1).jpg',
        bytes: SIZE_LIMITS.image + 1,
        limit: SIZE_LIMITS.image,
        leftOut: false,
      },
    ]);
  });

  it('marks a file over the hard cap as left out of the game', () => {
    const sizes = new Map([['Images/i%20(1).jpg', MAX_MEDIA_FILE_BYTES + 1]]);

    const [item] = buildReport(pack, SAMPLE_ENTRIES, sizes).oversize;

    expect(item?.leftOut).toBe(true);
  });

  it('stays quiet about files within the limits', () => {
    const sizes = new Map([['Audio/theme.mp3', 1000]]);

    expect(buildReport(pack, SAMPLE_ENTRIES, sizes).oversize).toEqual([]);
  });
});

describe('hasWarnings', () => {
  it('is false for a pack with nothing to say about it', () => {
    const clean = { missing: [], unused: [], external: [], oversize: [], fetched: [], failed: [] };

    expect(hasWarnings(clean)).toBe(false);
    expect(hasWarnings(buildReport(pack, SAMPLE_ENTRIES))).toBe(true);
  });
});
