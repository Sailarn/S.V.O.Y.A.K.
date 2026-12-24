import { describe, expect, it } from 'vitest';
import { markedParams, marksIn } from '@/screens/game/feedMarks';

/** Puts values where a translation would. */
function sentence(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
}

describe('feed marks', () => {
  it('finds the names and the points again in the finished sentence', () => {
    const params = markedParams({
      key: 'feed.verdict',
      params: { who: 'Богдан', subject: 'Оксана', change: '+300' },
    });

    expect(marksIn(sentence('{subject} {change}', params))).toEqual([
      { text: 'Оксана', mark: 'name' },
      { text: ' ', mark: null },
      { text: '+300', mark: 'points' },
    ]);
  });

  it('marks a score’s ends, and a new name’s, but not the seats of a swap', () => {
    const ends = { from: 1, to: 2 };

    const score = markedParams({ key: 'feed.scoreChanged', params: ends });
    const renamed = markedParams({ key: 'feed.nameAccepted', params: { from: 'А', to: 'Б' } });
    const swap = markedParams({ key: 'feed.seatsSwapped', params: ends });

    expect(marksIn(`${score.to}`)).toEqual([{ text: '2', mark: 'points' }]);
    expect(marksIn(`${renamed.to}`)).toEqual([{ text: 'Б', mark: 'name' }]);
    expect(swap).toEqual(ends);
  });

  it('marks each of several names', () => {
    const params = markedParams({ key: 'feed.unscored.passes', params: { names: 'А, Б' } });

    expect(marksIn(`${params.names}`)).toEqual([
      { text: 'А', mark: 'name' },
      { text: ', ', mark: null },
      { text: 'Б', mark: 'name' },
    ]);
  });
});
