import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { charactersRead, readingShare } from '@/screens/game/textReading';

const READING = { step: 0, startedAt: 1_000, until: 3_000 };

function text(value: string, waitForFinish = false): ContentItem {
  return { kind: 'text', source: 'inline', value, placement: 'screen', waitForFinish };
}

describe('readingShare', () => {
  it('runs from nothing to all of it over the reading', () => {
    const shares = [
      readingShare(READING, 500),
      readingShare(READING, 2_000),
      readingShare(READING, 9_000),
    ];

    expect(shares).toEqual([0, 0.5, 1]);
  });
});

describe('charactersRead', () => {
  it('fills the step’s text in order, the first before the next', () => {
    const prompt = [text('abcd'), text('efgh', true)];

    const read = charactersRead(prompt, READING, 0.75);

    expect(prompt.map((item) => read.get(item))).toEqual([4, 2]);
  });

  it('counts a letter part-way through, for it to fade in', () => {
    const prompt = [text('abcd', true)];

    const read = charactersRead(prompt, READING, 0.3);

    expect(read.get(prompt[0] as ContentItem)).toBeCloseTo(1.2);
  });

  it('leaves a later step’s text out, to show whole', () => {
    const prompt = [text('abcd', true), text('efgh', true)];

    const read = charactersRead(prompt, READING, 0.5);

    expect(prompt.map((item) => read.get(item))).toEqual([2, undefined]);
  });
});
