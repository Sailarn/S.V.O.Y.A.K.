import { describe, expect, it } from 'vitest';
import {
  isPointRight,
  parseRightPoint,
  pointTolerance,
  spotAsAnswer,
  spotFromAnswer,
} from './points.ts';

describe('parseRightPoint', () => {
  it('reads x,y and x,y,ratio — the ratio 1 when left out', () => {
    expect(parseRightPoint('0.46,0.7,1.33')).toEqual({ x: 0.46, y: 0.7, ratio: 1.33 });
    expect(parseRightPoint(' 0.5 , 0.5 ')).toEqual({ x: 0.5, y: 0.5, ratio: 1 });
  });

  it('refuses anything else', () => {
    expect(parseRightPoint('boat')).toBeNull();
    expect(parseRightPoint('0.5')).toBeNull();
    expect(parseRightPoint(undefined)).toBeNull();
  });
});

describe('pointTolerance', () => {
  it('is the pack’s, never less than 0.02', () => {
    expect(pointTolerance(0.05)).toBe(0.05);
    expect(pointTolerance(0)).toBe(0.02);
    expect(pointTolerance(undefined)).toBe(0.02);
  });
});

describe('isPointRight', () => {
  // SIGame's own sample: the boat on a 400×300 picture.
  const boat = { x: 0.46, y: 0.7, ratio: 1.33 };

  it('takes a tap within the tolerance', () => {
    expect(isPointRight({ x: 0.48, y: 0.72 }, boat, 0.05)).toBe(true);
  });

  it('measures across the picture’s width as the picture is, not stretched', () => {
    // 0.04 across on a wide picture is 0.053 of its height: just past 0.05.
    expect(isPointRight({ x: 0.5, y: 0.7 }, boat, 0.05)).toBe(false);
    expect(isPointRight({ x: 0.46, y: 0.74 }, boat, 0.05)).toBe(true);
  });
});

describe('spotAsAnswer', () => {
  it('comes back as it went', () => {
    expect(spotFromAnswer(spotAsAnswer({ x: 0.123456, y: 0.9 }))).toEqual({ x: 0.1235, y: 0.9 });
    expect(spotFromAnswer('')).toBeNull();
  });
});
