import { describe, expect, it } from 'vitest';
import { moveNote } from './moves.ts';

describe('moveNote', () => {
  it('keeps who moved, what they asked and the clocks at that moment', () => {
    const note = moveNote(
      { t: 'show_answer' },
      { who: { role: 'host' }, clocks: { 'open.thinkDeadline': 9000 }, bytes: 20 },
    );

    expect(note).toEqual({
      kind: 'move',
      t: 'show_answer',
      role: 'host',
      asked: {},
      bytes: 20,
      clocks: { 'open.thinkDeadline': 9000 },
    });
  });

  it('cuts a long text short', () => {
    const note = moveNote(
      { t: 'chat', text: 'а'.repeat(500) },
      { who: null, clocks: {}, bytes: 520 },
    );

    expect(note?.asked).toEqual({ text: 'а'.repeat(120) });
  });

  it('leaves out what the log notes in its own way', () => {
    expect(moveNote({ t: 'ping', at: 1 }, { who: null, clocks: {}, bytes: 10 })).toBeNull();
  });
});
