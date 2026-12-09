import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { promptAsRead, readingShare } from '@/screens/game/textReading';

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

describe('promptAsRead', () => {
  it('fills the step’s text in order, the first before the next', () => {
    const prompt = [text('abcd'), text('efgh', true)];

    const read = promptAsRead(prompt, READING, 0.75);

    expect(read.map((item) => item.value)).toEqual(['abcd', 'ef']);
  });

  it('leaves a later step’s text alone', () => {
    const prompt = [text('abcd', true), text('efgh', true)];

    const read = promptAsRead(prompt, READING, 0.5);

    expect(read.map((item) => item.value)).toEqual(['ab', 'efgh']);
  });
});
