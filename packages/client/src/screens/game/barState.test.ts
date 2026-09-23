import type { GameView, RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { barState } from '@/screens/game/barState.ts';

const game: GameView = {
  rounds: [],
  roundIndex: 1,
  pickerSeat: 1,
  open: null,
  pausedSince: null,
  pausedFor: null,
  final: null,
  show: null,
  intro: { name: '', authors: [], themes: [] },
  pickDeadline: null,
};

function room(phase: RoomView['phase'], view: GameView | null): Pick<RoomView, 'phase' | 'game'> {
  return { phase, game: view };
}

describe('barState', () => {
  it('says the table is waiting before the start', () => {
    expect(barState(room('lobby', null))).toEqual({ key: 'lobby.waiting', tone: 'warn' });
  });

  it('names the round being played', () => {
    const rounds = [{ name: '1', kind: 'normal' as const, themes: [] }];

    expect(barState(room('playing', { ...game, rounds: [...rounds, ...rounds] }))).toEqual({
      key: 'lobby.round',
      params: { current: 2, total: 2 },
      tone: 'neutral',
    });
  });

  it('says the game is paused, over the round', () => {
    expect(barState(room('playing', { ...game, pausedSince: 5_000 }))).toEqual({
      key: 'lobby.paused',
      tone: 'warn',
    });
  });

  it('says the game is over once it has ended', () => {
    expect(barState(room('ended', game))).toEqual({ key: 'end.badge', tone: 'accept' });
  });
});
