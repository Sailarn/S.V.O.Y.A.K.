import { describe, expect, it } from 'vitest';
import { racedWonByOther, useLiveServer } from './harness.ts';

useLiveServer();

/** The other player (seat 2) wins the race and is judged wrong, the question closed and
 *  its answer shown — where an appeal can start. */
async function judgedWrong() {
  const players = await racedWonByOther();
  players.host.socket.send(
    JSON.stringify({ t: 'judge', outcome: 'wrong', multiplier: 1, close: true }),
  );
  await players.other.next('room', (message) => message.room.game?.open?.reveal != null);
  return players;
}

const scoreOf = (room: { seats: { seat: number; score: number }[] }, seat: number) =>
  room.seats.find((each) => each.seat === seat)?.score;

describe('an appeal', () => {
  it('offers «Апеляція» to the player judged wrong once the answer is shown', async () => {
    const { host, picker, other } = await judgedWrong();

    const view = await other.current('room');

    expect(view.room.game?.open?.appealable).toEqual({ mine: [2], against: [] });
    host.close();
    picker.close();
    other.close();
  });

  it('turns the wrong answer right when the table votes for it, the host outvoted', async () => {
    const { host, picker, other } = await judgedWrong();
    const before = scoreOf((await other.current('room')).room, 2) ?? 0;

    other.socket.send(JSON.stringify({ t: 'appeal', kind: 'mine' }));
    await picker.next('room', (message) => message.room.game?.open?.appeal != null);
    picker.socket.send(JSON.stringify({ t: 'vote_appeal', right: true }));

    const settled = await other.next(
      'room',
      (message) => message.room.feed.at(-1)?.event === 'appealAccepted',
    );
    expect(settled.room.game?.open?.appeal).toBeUndefined();
    expect(scoreOf(settled.room, 2)).toBe(-before);
    expect(settled.room.game?.pickerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('holds the host at the shown answer until the vote is settled, and the host can settle it', async () => {
    const { host, picker, other } = await judgedWrong();
    other.socket.send(JSON.stringify({ t: 'appeal', kind: 'mine' }));
    await host.next('room', (message) => message.room.game?.open?.appeal != null);

    host.socket.send(JSON.stringify({ t: 'continue' }));
    host.socket.send(JSON.stringify({ t: 'settle_appeal', accept: false }));

    const settled = await host.next(
      'room',
      (message) => message.room.feed.at(-1)?.event === 'appealRejected',
    );
    expect(settled.room.game?.open).not.toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('offers nothing to a player the host has barred from appealing', async () => {
    const { host, picker, other } = await judgedWrong();

    host.socket.send(JSON.stringify({ t: 'set_appeal_right', seat: 2, allowed: false }));

    const view = await other.next('room', (message) => message.room.appealBarred.includes(2));
    expect(view.room.game?.open?.appealable).toBeUndefined();
    host.close();
    picker.close();
    other.close();
  });
});
