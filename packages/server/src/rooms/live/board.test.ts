import type { RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

function secondCellPlayed(message: { room: RoomView }): boolean | undefined {
  return message.room.game?.rounds[0]?.themes[0]?.questions[1]?.played;
}

describe('editing the board', () => {
  it('lets the host take a cell off the board and put it back', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(
      JSON.stringify({ t: 'set_cell', themeIndex: 0, questionIndex: 1, played: true }),
    );
    await picker.next('room', (message) => secondCellPlayed(message) === true);
    host.socket.send(
      JSON.stringify({ t: 'set_cell', themeIndex: 0, questionIndex: 1, played: false }),
    );
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(secondCellPlayed(view)).toBe(false);
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player editing the board', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(
      JSON.stringify({ t: 'set_cell', themeIndex: 0, questionIndex: 1, played: true }),
    );
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.rounds[0]?.themes[0]?.questions[1]?.played).toBe(false);
    host.close();
    picker.close();
    other.close();
  });
  it('ends the round once the host takes its last cells off', async () => {
    const { host, picker, other } = await playingRoom();
    const before = await picker.current('room', (message) => message.room.game !== null);
    const cells = (before.room.game?.rounds[0]?.themes ?? []).flatMap((theme, themeIndex) =>
      theme.questions.map((_, questionIndex) => ({ themeIndex, questionIndex })),
    );

    for (const cell of cells) {
      host.socket.send(JSON.stringify({ t: 'set_cell', ...cell, played: true }));
    }
    const view = await picker.next(
      'room',
      (message) => message.room.game?.show?.step === 'roundEnd',
    );

    expect(view.room.game?.show?.step).toBe('roundEnd');
    host.close();
    picker.close();
    other.close();
  });
});
