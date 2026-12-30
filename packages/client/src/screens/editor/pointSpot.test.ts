import {
  insertContentItem,
  newMediaItem,
  newQuestion,
  questionSettings,
  withAnswerType,
  withPointAnswer,
} from '@svoyak/siq/document';
import { describe, expect, it } from 'vitest';
import { largestTolerance, pointPicture, rightRing } from '@/screens/editor/pointSpot';

const NO_RATIO = { x: 0.5, y: 0.5, tolerance: 0.02, ratio: null };

describe('rightRing', () => {
  it('is the spot and the tolerance the pack names', () => {
    const question = withPointAnswer(withAnswerType(newQuestion(100), 'point'), 0.25, 0.75, 0.1);

    const ring = rightRing(questionSettings(question));

    expect(ring).toEqual({ x: 0.25, y: 0.75, tolerance: 0.1, ratio: null });
  });

  it('stands in the middle until a spot is chosen', () => {
    const question = withAnswerType(newQuestion(100), 'point');

    const ring = rightRing(questionSettings(question));

    expect(ring).toMatchObject({ x: 0.5, y: 0.5, ratio: null });
  });
});

describe('pointPicture', () => {
  it('is the last of the pictures, as the game takes it', () => {
    const question = [
      newMediaItem('image', 'hint.jpg'),
      newMediaItem('image', 'map.png'),
      newMediaItem('audio', 'song.mp3'),
    ].reduce(
      (edited, item, index) => insertContentItem(edited, ['question'], index, item),
      newQuestion(100),
    );

    expect(pointPicture(question)).toMatchObject({ kind: 'image', value: 'map.png' });
  });

  it('is none when the question has no picture', () => {
    expect(pointPicture(newQuestion(100))).toBeNull();
  });
});

describe('largestTolerance', () => {
  it('fits the circle, measured by the width, into the shorter side', () => {
    expect(largestTolerance(2, NO_RATIO)).toBe(0.25);
    expect(largestTolerance(0.5, NO_RATIO)).toBe(0.5);
  });

  it('measures by the height when the pack names the ratio', () => {
    expect(largestTolerance(2, { ...NO_RATIO, ratio: 2 })).toBe(0.5);
    expect(largestTolerance(0.5, { ...NO_RATIO, ratio: 0.5 })).toBe(0.25);
  });

  it('is never under the closest a tap is judged, on a very long picture', () => {
    expect(largestTolerance(100, NO_RATIO)).toBe(0.02);
  });
});
