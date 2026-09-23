import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { pack } from './fixture.ts';
import { pickQuestion } from './pick.ts';
import { privateTo } from './privacy.ts';
import { startGameRecord } from './record.ts';

function staking(): OpenQuestion {
  const game = startGameRecord(pack, [1, 2, 3]);
  pickQuestion(game, pack, { themeIndex: 1, questionIndex: 1 }, [1, 2, 3]);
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
    open.allAnswer = { pending: [2] };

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
    pickQuestion(game, pack, { themeIndex: 0, questionIndex: 0 }, [1, 2]);
    const open = game.open;
    if (!open) throw new Error('no open question');

    expect(privateTo(open, { host: false, seat: 1 })).toBe(open);
  });
});
