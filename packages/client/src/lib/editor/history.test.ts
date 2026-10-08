import { describe, expect, it } from 'vitest';
import {
  canRedo,
  canUndo,
  HISTORY_LIMIT,
  record,
  redo,
  startHistory,
  undo,
} from '@/lib/editor/history';

describe('history', () => {
  it('starts with nothing to undo or redo', () => {
    const history = startHistory('a');

    expect([canUndo(history), canRedo(history)]).toEqual([false, false]);
  });

  it('steps back and forth through recorded values', () => {
    const history = record(record(startHistory('a'), 'b'), 'c');

    const back = undo(undo(history));
    const forth = redo(back);

    expect(back.present).toBe('a');
    expect(forth.present).toBe('b');
    expect(canRedo(forth)).toBe(true);
  });

  it('forgets what could be redone once something new is recorded', () => {
    const history = undo(record(startHistory('a'), 'b'));

    const branched = record(history, 'c');

    expect(canRedo(branched)).toBe(false);
    expect(undo(branched).present).toBe('a');
  });

  it('records nothing when the value has not changed', () => {
    const history = startHistory('a');

    expect(record(history, 'a')).toBe(history);
  });

  it('leaves the history as it is when there is nothing to undo or redo', () => {
    const history = startHistory('a');

    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it('keeps at most the limit of past steps', () => {
    let history = startHistory(0);
    for (let step = 1; step <= HISTORY_LIMIT + 10; step++) history = record(history, step);

    expect(history.past).toHaveLength(HISTORY_LIMIT);
    expect(history.past[0]).toBe(10);
  });
});
