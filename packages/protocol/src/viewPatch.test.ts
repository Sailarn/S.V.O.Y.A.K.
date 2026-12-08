import { describe, expect, it } from 'vitest';
import { applyPatch, diffView } from './viewPatch.ts';

const room = {
  name: 'Гра',
  seats: [
    { seat: 1, name: 'Оксана', score: 100 },
    { seat: 2, name: 'Люся', score: 0 },
  ],
  game: { roundIndex: 0, open: { step: 1, reveal: null }, pausedSince: null },
};

describe('diffView', () => {
  it('is empty when nothing changed', () => {
    expect(diffView(room, structuredClone(room))).toEqual([]);
  });

  it('names only the place that changed', () => {
    const after = structuredClone(room);
    after.seats[1] = { seat: 2, name: 'Люся', score: 200 };

    expect(diffView(room, after)).toEqual([[['seats', 1, 'score'], 200]]);
  });

  it('replaces a list whose length changed, and takes a key away', () => {
    const after: Record<string, unknown> = structuredClone(room);
    after.seats = [room.seats[0]];
    delete after.game;

    expect(diffView(room, after)).toEqual([[['game']], [['seats'], [room.seats[0]]]]);
  });
});

describe('applyPatch', () => {
  it('turns the old view into the new one, sharing what is untouched', () => {
    const after = structuredClone(room);
    after.game.open = { step: 2, reveal: null };
    after.name = 'Нова гра';

    const patched = applyPatch(room, diffView(room, after));

    expect(patched).toEqual(after);
    expect(patched.seats).toBe(room.seats);
  });

  it('takes away a key the new view no longer has', () => {
    const after: Record<string, unknown> = structuredClone(room);
    delete after.game;

    expect(applyPatch(room, diffView(room, after))).toEqual(after);
  });

  it('puts in a value where there was none', () => {
    const after = structuredClone(room);
    after.game.pausedSince = 123 as unknown as null;

    expect(applyPatch(room, diffView(room, after))).toEqual(after);
  });
});
