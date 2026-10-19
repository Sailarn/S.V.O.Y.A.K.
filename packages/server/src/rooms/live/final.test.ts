import { type CreateRoom, DEFAULT_SOUND_MAP, type RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { everyoneWrites, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

const EVERYONE_PLAYS: Partial<CreateRoom> = {
  rules: {
    thinkSeconds: 25,
    answerSeconds: 25,
    falseStart: true,
    falseStartSeconds: 3,
    penalty: true,
    automatic: false,
    watchersOnlySound: false,
    finalForEveryone: true,
    autoPause: true,
    soundMap: DEFAULT_SOUND_MAP,
  },
};

function isFinalQuestion(message: { room: RoomView }): boolean {
  return message.room.game?.roundIndex === 1 && message.room.game.open != null;
}

describe("SIGame's final", () => {
  it('takes only the players with points, and opens its one theme for everyone to stake', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 500 }));

    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    const view = await picker.next('room', isFinalQuestion);

    expect(view.room.game?.final?.seats).toEqual([1]);
    expect(view.room.game?.open?.kind).toBe('stakeAll');
    expect(view.room.game?.open?.stakeAll?.seats).toEqual([1]);
    host.close();
    picker.close();
    other.close();
  });

  it('takes every seated player when the room says everyone plays the final', async () => {
    const { host, picker, other } = await playingRoom(EVERYONE_PLAYS);

    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    const view = await picker.next('room', isFinalQuestion);

    expect(view.room.game?.final?.seats).toEqual([1, 2]);
    host.close();
    picker.close();
    other.close();
  });

  it('is played through — stakes, written answers, verdicts — and ends the game', async () => {
    const players = await playingRoom(EVERYONE_PLAYS);
    const { host, picker, other } = players;
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 500 }));
    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    await picker.next('room', isFinalQuestion);

    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 400 }));
    other.socket.send(JSON.stringify({ t: 'set_stake', amount: 0 }));
    await picker.next(
      'room',
      (message) => isFinalQuestion(message) && message.room.game?.open?.allAnswer != null,
    );
    await everyoneWrites(players, isFinalQuestion);
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, outcome: 'wrong' }));
    await picker.next(
      'room',
      (message) => isFinalQuestion(message) && message.room.game?.open?.reveal != null,
    );
    host.socket.send(JSON.stringify({ t: 'continue' }));
    const ended = await picker.next('room', (message) => message.room.phase === 'ended');

    expect(ended.room.seats.find((seat) => seat.seat === 1)?.score).toBe(900);
    host.close();
    picker.close();
    other.close();
  });

  it('ends the game when every theme is to be played and none is left', async () => {
    const players = await playingRoom({
      rules: { ...EVERYONE_PLAYS.rules, finalAllThemes: true } as CreateRoom['rules'],
    });
    const { host, picker, other } = players;
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 500 }));
    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    await picker.next('room', isFinalQuestion);

    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 400 }));
    other.socket.send(JSON.stringify({ t: 'set_stake', amount: 0 }));
    await picker.next(
      'room',
      (message) => isFinalQuestion(message) && message.room.game?.open?.allAnswer != null,
    );
    await everyoneWrites(players, isFinalQuestion);
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, outcome: 'wrong' }));
    await picker.next(
      'room',
      (message) => isFinalQuestion(message) && message.room.game?.open?.reveal != null,
    );
    host.socket.send(JSON.stringify({ t: 'continue' }));
    const ended = await picker.next('room', (message) => message.room.phase === 'ended');

    expect(ended.room.seats.find((seat) => seat.seat === 1)?.score).toBe(900);
    host.close();
    picker.close();
    other.close();
  });
});
