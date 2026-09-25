import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { answerTextSize, partAnswer } from '@/screens/game/answerLayout';

const item = (kind: ContentItem['kind'], value: string): ContentItem => ({
  kind,
  value,
  source: 'inline',
  placement: 'screen',
  waitForFinish: true,
});

describe('answerTextSize', () => {
  it('shrinks as the answer gets longer', () => {
    expect(answerTextSize(18)).toBe('text-far-lg');
    expect(answerTextSize(60)).toBe('text-far-md');
    expect(answerTextSize(200)).toBe('text-far-sm');
  });
});

describe('partAnswer', () => {
  it('parts the words from the clips and pictures, each in its own order', () => {
    const content = [item('text', 'Зробиться скріншот'), item('video', 'b.mp4'), item('text', 'c')];

    expect(partAnswer(content)).toEqual({
      words: [content[0], content[2]],
      media: [content[1]],
    });
  });
});
