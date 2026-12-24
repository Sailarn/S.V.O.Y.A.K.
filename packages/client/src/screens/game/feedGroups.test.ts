import type { FeedDetail, FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { byQuestion, seatsWithoutLine } from '@/screens/game/feedGroups';

const heading: FeedDetail = {
  kind: 'question',
  theme: 'Кіно',
  price: 300,
  questionKind: 'simple',
  round: 0,
};

function verdict(seat: number): FeedDetail {
  return {
    ...{ kind: 'verdict', subject: 'Оля', seat, questionKind: 'simple', round: 0, before: 0 },
    ...{ outcome: 'right', delta: 300, multiplier: 1, theme: 'Кіно', price: 300 },
  };
}

function line(id: string, more: Partial<FeedEntry> = {}): FeedEntry {
  return { id, at: 0, kind: 'event', who: '', ...more };
}

describe('byQuestion', () => {
  it('gathers each question’s lines under its heading, however late they came', () => {
    const feed = [
      line('first', { detail: heading }),
      line('paused'),
      line('one', { question: 'first' }),
      line('second', { detail: heading }),
      line('two', { question: 'second' }),
      line('late', { question: 'first' }),
    ];

    const placed = byQuestion(feed).map(({ entry, nested }) =>
      nested ? `-${entry.id}` : entry.id,
    );

    expect(placed).toEqual(['first', '-one', '-late', 'paused', 'second', '-two']);
  });

  it('leaves a line whose heading is gone where it came', () => {
    const placed = byQuestion([line('one', { question: 'gone' }), line('two')]);

    expect(placed.map(({ entry }) => entry.id)).toEqual(['one', 'two']);
  });
});

describe('seatsWithoutLine', () => {
  it('leaves out who already has points or a verdict under the heading', () => {
    const feed = [
      line('first', { detail: heading }),
      line('one', { question: 'first', detail: verdict(1) }),
      line('other', { question: 'second', detail: verdict(2) }),
    ];

    expect(seatsWithoutLine([{ seat: 1 }, { seat: 2 }], { feed, heading: 'first' })).toEqual([
      { seat: 2 },
    ]);
  });
});
