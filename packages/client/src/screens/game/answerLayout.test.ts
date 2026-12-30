import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { answerTextSize, partAnswer, sharesTheStage } from '@/screens/game/answerLayout';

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

describe('sharesTheStage', () => {
  it('leaves one short answer above its clip', () => {
    expect(sharesTheStage(['Rotoscoping'])).toBe(false);
  });

  it('puts a sentence beside it', () => {
    expect(sharesTheStage(['Tracing the outlines of real footage, frame by frame'])).toBe(true);
  });

  it('puts several answers beside it, however short', () => {
    expect(sharesTheStage(['Rotoscoping', 'Rotoscope'])).toBe(true);
  });
});
