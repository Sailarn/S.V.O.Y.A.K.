import type { BoardRound, FeedDetail, FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { finishedHeadings, headingOf, resultsOf } from '@/screens/game/finishedLines';

const cell = { themeIndex: 0, questionIndex: 0 };
const heading: Extract<FeedDetail, { kind: 'question' }> = {
  ...{ kind: 'question', theme: 'Кіно', price: 300, questionKind: 'simple', round: 0 },
  ...{ cell, over: true },
};
const line = (id: string, more: Partial<FeedEntry> = {}): FeedEntry => ({
  ...{ id, at: 0, kind: 'event', who: '' },
  ...more,
});
const board = (played: boolean): BoardRound[] => [
  {
    name: '1',
    kind: 'normal',
    themes: [{ name: 'Кіно', questions: [{ price: 300, played, opened: true }] }],
  },
];

describe('finishedHeadings', () => {
  it('are those of questions played on the board as it stands', () => {
    const feed = [line('over', { detail: heading }), line('paused')];

    expect([...finishedHeadings(feed, board(true))]).toEqual(['over']);
    expect([...finishedHeadings(feed, board(false))]).toEqual([]);
  });

  it('leave out one still open, and one from before its cell was kept', () => {
    const { over: _over, ...open } = heading;
    const { cell: _cell, ...old } = heading;
    const feed = [line('open', { detail: open }), line('old', { detail: old })];

    expect([...finishedHeadings(feed, board(true))]).toEqual([]);
  });
});

describe('a question’s lines', () => {
  it('belong to its heading, and say who scored what', () => {
    const verdict: FeedDetail = {
      ...{ kind: 'verdict', subject: 'Оля', seat: 1, questionKind: 'simple', round: 0 },
      ...{ outcome: 'right', before: 0, delta: 300, multiplier: 1, theme: 'Кіно', price: 300 },
    };
    const scored = line('one', { question: 'over', detail: verdict });

    expect([line('over', { detail: heading }), scored, line('paused')].map(headingOf)).toEqual([
      'over',
      'over',
      undefined,
    ]);
    expect(resultsOf([scored, line('paused')], 'over')).toEqual([
      { id: 'one', subject: 'Оля', delta: 300 },
    ]);
  });
});
