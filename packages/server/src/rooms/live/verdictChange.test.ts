import type { RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { racedWonByOther, useLiveServer } from './harness.ts';

useLiveServer();

type RoomMessage = { room: RoomView };
const verdictLine = (message: RoomMessage) =>
  message.room.feed.find((entry) => entry.event === 'verdict');
const outcomeOf = (message: RoomMessage) => {
  const detail = verdictLine(message)?.detail;
  return detail?.kind === 'verdict' ? detail.outcome : null;
};
const scoreOf = (message: RoomMessage, seat: number) =>
  message.room.seats.find((entry) => entry.seat === seat)?.score;

describe('changing a verdict after the fact', () => {
  it("moves only that seat's score, by the difference, and says so", async () => {
    // Seat 2 won the race for Cinema 100; the room plays with the penalty.
    const { host, picker, other } = await racedWonByOther();
    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const judged = await picker.next('room', (message) => verdictLine(message) !== undefined);
    const entryId = verdictLine(judged)?.id ?? '';

    host.socket.send(
      JSON.stringify({ t: 'change_verdict', entryId, outcome: 'wrong', multiplier: 1 }),
    );
    const changed = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'verdictChanged'),
    );

    expect(scoreOf(judged, 2)).toBe(100);
    expect(scoreOf(changed, 2)).toBe(-100);
    expect(verdictLine(changed)?.detail).toMatchObject({
      outcome: 'wrong',
      delta: -100,
      changed: true,
    });
    expect(changed.room.feed.at(-1)?.detail).toMatchObject({
      kind: 'verdictChange',
      from: { outcome: 'right', multiplier: 1 },
      to: { outcome: 'wrong', multiplier: 1 },
      delta: -200,
    });
    host.close();
    picker.close();
    other.close();
  });

  it('can make it a pass, worth nothing either way, or scale it', async () => {
    const { host, picker, other } = await racedWonByOther();
    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const judged = await picker.next('room', (message) => verdictLine(message) !== undefined);
    const entryId = verdictLine(judged)?.id ?? '';

    host.socket.send(
      JSON.stringify({ t: 'change_verdict', entryId, outcome: 'pass', multiplier: 1 }),
    );
    const passed = await picker.next('room', (message) => outcomeOf(message) === 'pass');
    host.socket.send(
      JSON.stringify({ t: 'change_verdict', entryId, outcome: 'right', multiplier: 2 }),
    );
    const doubled = await picker.next('room', (message) => scoreOf(message, 2) === 200);

    expect(verdictLine(passed)?.detail).toMatchObject({ outcome: 'pass', delta: 0 });
    expect(verdictLine(doubled)?.detail).toMatchObject({ multiplier: 2, delta: 200 });
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking to change one', async () => {
    const { host, picker, other } = await racedWonByOther();
    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const judged = await picker.next('room', (message) => verdictLine(message) !== undefined);
    const entryId = verdictLine(judged)?.id ?? '';

    other.socket.send(
      JSON.stringify({ t: 'change_verdict', entryId, outcome: 'wrong', multiplier: 1 }),
    );
    other.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(scoreOf(view, 2)).toBe(100);
    host.close();
    picker.close();
    other.close();
  });
});

describe('a pass verdict', () => {
  it('scores nobody and shows the answer: the question ends there, the turn unmoved', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'pass' }));
    const view = await picker.next('room', (message) => verdictLine(message) !== undefined);

    expect(scoreOf(view, 2)).toBe(0);
    expect(view.room.game?.open?.reveal).not.toBeNull();
    expect(view.room.game?.pickerSeat).toBe(1);
    expect(verdictLine(view)?.detail).toMatchObject({ outcome: 'pass', delta: 0 });
    host.close();
    picker.close();
    other.close();
  });
});
