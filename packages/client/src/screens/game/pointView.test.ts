import type { OpenQuestion } from '@svoyak/protocol';
import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { answersByPoint, pointMarkers, pointPictureOf } from '@/screens/game/pointView';

const item = (kind: ContentItem['kind'], value: string): ContentItem => ({
  kind,
  value,
  source: 'pack',
  placement: 'screen',
  waitForFinish: true,
});

const base = {
  point: { tolerance: 0.05, ratio: 1, taps: [] },
  reveal: null,
  race: { openedAt: 0, winnerSeat: 2 },
  answers: {},
  answerDeadline: null,
} as unknown as OpenQuestion;

describe('pointPictureOf', () => {
  it('answers on the question’s last picture', () => {
    expect(
      pointPictureOf([item('image', 'a.png'), item('text', 'Find it'), item('image', 'b.png')])
        ?.value,
    ).toBe('b.png');
    expect(pointPictureOf([item('text', 'none')])).toBeUndefined();
  });
});

describe('answersByPoint', () => {
  it('is the seat holding the floor, until it is decided', () => {
    expect(answersByPoint(base, 2)).toBe(true);
    expect(answersByPoint(base, 1)).toBe(false);
    expect(answersByPoint({ ...base, reveal: { right: [], content: [] } }, 2)).toBe(false);
  });

  it('is every seat still to answer, once an everyone-answers question is writing', () => {
    const everyone = { ...base, race: null, allAnswer: { pending: [1, 3] }, answerDeadline: 9 };

    expect(answersByPoint(everyone, 3)).toBe(true);
    expect(answersByPoint({ ...everyone, answerDeadline: null }, 3)).toBe(false);
  });
});

describe('pointMarkers', () => {
  const taps = [
    { seat: 1, x: 0.1, y: 0.1, right: false },
    { seat: 2, x: 0.5, y: 0.5, right: true },
  ];
  const names = { 1: 'Оксана', 2: 'Петро' };

  it('shows only the wrong taps before the reveal, and this seat’s own sent spot', () => {
    const open = {
      ...base,
      point: { ...base.point, taps },
      answers: { 3: '0.3,0.3' },
    } as OpenQuestion;

    expect(pointMarkers(open, { seat: 3, names })).toEqual([
      { x: 0.1, y: 0.1, tone: 'wrong' },
      { x: 0.3, y: 0.3, tone: 'chosen' },
    ]);
  });

  it('shows every tap with its player once revealed', () => {
    const open = {
      ...base,
      point: { ...base.point, taps },
      reveal: { right: [], content: [], point: { x: 0.5, y: 0.5 } },
    } as OpenQuestion;

    expect(pointMarkers(open, { seat: null, names })).toEqual([
      { x: 0.1, y: 0.1, tone: 'wrong', label: 'Оксана' },
      { x: 0.5, y: 0.5, tone: 'right', label: 'Петро' },
    ]);
  });
});
