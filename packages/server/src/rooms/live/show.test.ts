import type { RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { connect, createRoom, useLiveServer } from './harness.ts';

useLiveServer();

async function startedRoom() {
  const room = await createRoom({ name: 'Шоу', players: 3 });
  const host = await connect();
  host.join(room.roomId, 'host');
  await host.next('joined');
  const picker = await connect();
  picker.join(room.roomId, 'player');
  await picker.next('joined');
  const other = await connect();
  other.join(room.roomId, 'player');
  await other.next('joined');

  host.socket.send(JSON.stringify({ t: 'start' }));
  const view = await picker.next('room', (message) => message.room.game != null);
  return { host, picker, other, view };
}

function showStepIs(step: string) {
  return (message: { room: RoomView }) => message.room.game?.show?.step === step;
}

describe('the show that opens the game', () => {
  it('begins with the pack, every theme of the game included', async () => {
    const { host, picker, other, view } = await startedRoom();

    expect(view.room.game?.show?.step).toBe('package');
    expect(view.room.game?.intro.themes).toEqual(['Cinema', 'Music', 'History']);
    host.close();
    picker.close();
    other.close();
  });

  it('moves on when the host presses «Далі», and a player cannot', async () => {
    const { host, picker, other } = await startedRoom();

    picker.socket.send(JSON.stringify({ t: 'advance_show' }));
    host.socket.send(JSON.stringify({ t: 'advance_show' }));
    const view = await other.next('room', showStepIs('gameThemes'));

    expect(view.room.game?.show?.step).toBe('gameThemes');
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a pick until the show is over', async () => {
    const { host, picker, other } = await startedRoom();

    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
    host.socket.send(JSON.stringify({ t: 'advance_show' }));
    const view = await other.next('room', showStepIs('gameThemes'));

    expect(view.room.game?.open).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('asks the host who picks first when everyone is on the same score', async () => {
    const { host, picker, other } = await startedRoom();
    for (let card = 0; card < 4; card += 1) {
      host.socket.send(JSON.stringify({ t: 'advance_show' }));
    }
    const asked = await other.next('room', showStepIs('chooseFirst'));

    host.socket.send(JSON.stringify({ t: 'choose_first', seat: 2 }));
    const board = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.show === null,
    );

    expect(asked.room.game?.show?.candidates).toEqual([1, 2]);
    expect(board.room.game?.pickerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('gives the first pick to the lowest score without asking', async () => {
    const { host, picker, other } = await startedRoom();
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: 300 }));

    for (let card = 0; card < 4; card += 1) {
      host.socket.send(JSON.stringify({ t: 'advance_show' }));
    }
    const board = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.show === null,
    );

    expect(board.room.game?.pickerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('is skipped by a jump to another round', async () => {
    const { host, picker, other } = await startedRoom();

    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    const view = await other.next('room', (message) => message.room.game?.roundIndex === 1);

    expect(view.room.game?.show).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});
