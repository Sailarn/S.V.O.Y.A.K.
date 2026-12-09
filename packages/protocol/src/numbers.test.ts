import { describe, expect, it } from 'vitest';
import { judgeGuess, parseNumber } from './numbers.ts';

describe('parseNumber', () => {
  it('reads a number with a decimal comma and spaced thousands', () => {
    const value = parseNumber(' 1 234,5 ');

    expect(value).toBe(1234.5);
  });

  it('reads a negative number', () => {
    const value = parseNumber('−40');

    expect(value).toBe(-40);
  });

  it('has none for words', () => {
    const value = parseNumber('about ten');

    expect(value).toBeNull();
  });
});

describe('judgeGuess', () => {
  it('counts a guess within the deviation', () => {
    const judged = judgeGuess(1912, 1914, 2);

    expect(judged).toEqual({ off: -2, right: true });
  });

  it('turns down a guess past it', () => {
    const judged = judgeGuess(1920, 1914, 2);

    expect(judged).toEqual({ off: 6, right: false });
  });
});
