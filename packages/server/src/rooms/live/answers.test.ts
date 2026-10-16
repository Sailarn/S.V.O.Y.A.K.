import { describe, expect, it } from 'vitest';
import { playingRoom, racedWonByOther, showPicked, useLiveServer } from './harness.ts';

useLiveServer();

async function writingForAll() {
  const players = await playingRoom();
  // Cinema's fifth cell (price 500) is the sample pack's forAll question.
  players.picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
  await showPicked(players.host, { themeIndex: 0, questionIndex: 4 });
  await players.picker.next('room', (message) => message.room.game?.open?.kind === 'forAll');
  players.host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
  await players.picker.next('room', (message) => message.room.game?.open?.answerDeadline != null);
  return players;
}

describe('typed answers', () => {
  it('shows the host every answer, and a player only their own until it is judged', async () => {
    const { host, picker, other } = await writingForAll();

    picker.socket.send(JSON.stringify({ t: 'submit_answer', text: 'Борат' }));
    other.socket.send(JSON.stringify({ t: 'submit_answer', text: 'Брюно' }));
    const hostView = await host.next(
      'room',
      (message) => Object.keys(message.room.game?.open?.answers ?? {}).length === 2,
    );
    const otherView = await other.next(
      'room',
      (message) => Object.keys(message.room.game?.open?.answers ?? {}).length === 2,
    );

    expect(hostView.room.game?.open?.answers).toEqual({ 1: 'Борат', 2: 'Брюно' });
    expect(otherView.room.game?.open?.answers).toEqual({ 1: null, 2: 'Брюно' });
    host.close();
    picker.close();
    other.close();
  });

  it("shows the table a seat's answer and verdict at the reveal", async () => {
    const { host, picker, other } = await writingForAll();
    picker.socket.send(JSON.stringify({ t: 'submit_answer', text: 'Борат' }));
    other.socket.send(JSON.stringify({ t: 'submit_answer', text: 'Брюно' }));
    await host.next(
      'room',
      (message) => Object.keys(message.room.game?.open?.answers ?? {}).length === 2,
    );

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'finish_answers' }));
    const view = await other.next(
      'room',
      (message) => message.room.game?.open?.verdicts[1] != null,
    );

    expect(view.room.game?.open?.reveal).not.toBeNull();
    expect(view.room.game?.open?.answers[1]).toBe('Борат');
    expect(view.room.game?.open?.verdicts[1]).toEqual({ outcome: 'right', delta: 500 });
    host.close();
    picker.close();
    other.close();
  });

  it('lets the seat holding the floor type its answer instead of saying it', async () => {
    const { host, picker, other } = await racedWonByOther();

    other.socket.send(JSON.stringify({ t: 'submit_answer', text: 'Inception' }));
    const view = await host.next('room', (message) => message.room.game?.open?.answers[2] != null);

    expect(view.room.game?.open?.answers).toEqual({ 2: 'Inception' });
    host.close();
    picker.close();
    other.close();
  });
});
