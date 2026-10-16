import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { pack, pickShown } from './fixture.ts';
import { privateTo } from './privacy.ts';
import { startGameRecord } from './record.ts';

function staking(): OpenQuestion {
  const game = startGameRecord(pack, [1, 2, 3]);
  pickShown(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2, 3]);
  const open = game.open;
  if (!open?.stakeAll) throw new Error('not a stakeAll question');
  open.stakeAll.stakes = { 1: 300, 2: 500 };
  open.stakeAll.pending = [3];
  return open;
}

describe('privateTo', () => {
  it('shows the host every stake', () => {
    expect(privateTo(staking(), { host: true, seat: null }).stakeAll?.stakes).toEqual({
      1: 300,
      2: 500,
    });
  });

  it("shows a player their own stake and nobody else's", () => {
    expect(privateTo(staking(), { host: false, seat: 1 }).stakeAll?.stakes).toEqual({ 1: 300 });
    expect(privateTo(staking(), { host: false, seat: null }).stakeAll?.stakes).toEqual({});
  });

  it("shows a seat's stake to everyone once the host has judged that seat", () => {
    const open = staking();
    open.verdicts = { 1: { outcome: 'right', delta: 300 } };

    expect(privateTo(open, { host: false, seat: 3 }).stakeAll?.stakes).toEqual({ 1: 300 });
  });

  it('shows everything once the question is decided', () => {
    const open = { ...staking(), reveal: { right: ['x'], content: [] } };

    expect(privateTo(open, { host: false, seat: 3 }).stakeAll?.stakes).toEqual({
      1: 300,
      2: 500,
    });
  });

  it('leaves a question with nothing private untouched', () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    if (!game.open) throw new Error('no open question');
    const { hostAnswer: _hostAnswer, ...open } = game.open;

    expect(privateTo(open, { host: false, seat: 1 })).toBe(open);
  });

  it("hides another seat's typed answer until it is judged, keeping only that it was sent", () => {
    const open = { ...staking(), answers: { 1: 'Борат', 2: 'Брюно' } };
    open.verdicts = { 2: { outcome: 'wrong', delta: -500 } };

    expect(privateTo(open, { host: false, seat: 3 }).answers).toEqual({ 1: null, 2: 'Брюно' });
    expect(privateTo(open, { host: false, seat: 1 }).answers).toEqual({ 1: 'Борат', 2: 'Брюно' });
    expect(privateTo(open, { host: true, seat: null }).answers).toEqual({ 1: 'Борат', 2: 'Брюно' });
  });

  it("keeps the author's note for the host from everyone but the host", () => {
    const noted = { ...staking(), hostNote: 'Accept "Kyiv" too' };

    expect(privateTo(noted, { host: true, seat: null }).hostNote).toBe('Accept "Kyiv" too');
    expect(privateTo(noted, { host: false, seat: 1 }).hostNote).toBeUndefined();
    expect(privateTo(noted, { host: false, seat: null }).hostNote).toBeUndefined();
  });

  it('gives the answer to the host alone while the question is on', () => {
    const answered = { ...staking(), hostAnswer: { right: ['Kyiv'], wrong: ['Lviv'] } };

    expect(privateTo(answered, { host: true, seat: null }).hostAnswer?.wrong).toEqual(['Lviv']);
    expect(privateTo(answered, { host: false, seat: 1 }).hostAnswer).toBeUndefined();
    expect(privateTo(answered, { host: false, seat: null }).hostAnswer).toBeUndefined();
  });

  it("keeps the host's marks from every player, the marked seat too, and gives them to the host", () => {
    const game = startGameRecord(pack, [1, 2]);
    pickShown(game, pack, { themeIndex: 0, questionIndex: 4 }, [1, 2]);
    const open = game.open;
    if (!open?.allAnswer) throw new Error('not a forAll question');
    open.allAnswer.marks = { 1: { outcome: 'right', multiplier: 1 } };

    expect(privateTo(open, { host: false, seat: 1 }).allAnswer).toEqual({ pending: [1, 2] });
    expect(privateTo(open, { host: true, seat: null }).allAnswer?.marks).toEqual({
      1: { outcome: 'right', multiplier: 1 },
    });
  });
});
