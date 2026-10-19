import type { FeedDetail, FeedEntry } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  type connect,
  openQuestion,
  racedWonByOther,
  type Seen,
  useLiveServer,
} from './harness.ts';

useLiveServer();

type Client = Awaited<ReturnType<typeof connect>>;
type Unscored = Extract<FeedDetail, { kind: 'unscored' }>;
type RoomSeen = Extract<Seen, { t: 'room' }>;

function unscoredLine(message: RoomSeen): (FeedEntry & { detail: Unscored }) | undefined {
  return message.room.feed.find(
    (entry): entry is FeedEntry & { detail: Unscored } => entry.detail?.kind === 'unscored',
  );
}

/** The broadcast that carries the question's unscored line. */
function nextUnscored(client: Client, matches: (detail: Unscored) => boolean = () => true) {
  return client.next('room', (message) => {
    const line = unscoredLine(message);
    return line !== undefined && matches(line.detail);
  });
}

async function armed(table: { host: Client; picker: Client }): Promise<number> {
  table.host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
  const message = await table.picker.next('room', (seen) => seen.room.game?.open?.race != null);
  return message.room.game?.open?.race?.openedAt ?? 0;
}

describe('a question nobody scored on', () => {
  it('leaves a line when the host skips it, naming who held the answer', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'give_up' }));
    const message = await nextUnscored(host);

    const line = unscoredLine(message);
    expect(line?.detail).toEqual(
      expect.objectContaining({ ending: 'skipped', holder: expect.any(String), passed: [] }),
    );
    expect(line?.detail.price).toBeGreaterThan(0);
    host.close();
    picker.close();
    other.close();
  });

  it('says so when everyone passed, and who', async () => {
    const table = await openQuestion();
    await armed(table);

    table.picker.socket.send(JSON.stringify({ t: 'pass_question' }));
    table.other.socket.send(JSON.stringify({ t: 'pass_question' }));
    const message = await nextUnscored(table.host);

    expect(unscoredLine(message)?.detail).toEqual(
      expect.objectContaining({ ending: 'passed', holder: null }),
    );
    expect(unscoredLine(message)?.detail.passed).toHaveLength(2);
    table.host.close();
    table.picker.close();
    table.other.close();
  });

  it('says so when every answer was wrong', async () => {
    const { host, picker, other } = await racedWonByOther();
    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    await picker.next('room', (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0);
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.race != null && message.room.game.open.lockedOut.length > 0,
    );
    picker.socket.send(JSON.stringify({ t: 'buzz', at: armed.room.game?.open?.race?.openedAt }));
    // Seat 2 won the first race; only seat 1 can win this one.
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const message = await nextUnscored(host);

    expect(unscoredLine(message)?.detail.ending).toBe('wrong');
    host.close();
    picker.close();
    other.close();
  });

  it('leaves no line when somebody got it right', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right', multiplier: 1 }));
    const message = await host.next('room', (seen) => seen.room.game?.open?.reveal != null);

    expect(unscoredLine(message)).toBeUndefined();
    host.close();
    picker.close();
    other.close();
  });
});

describe('awarding a question nobody scored on', () => {
  it('scores it as the host says, and the line names who it went to', async () => {
    const { host, picker, other } = await racedWonByOther();
    host.socket.send(JSON.stringify({ t: 'give_up' }));
    const skipped = await nextUnscored(host);
    const line = unscoredLine(skipped);
    const seat = skipped.room.seats[0];
    if (!line || !seat) throw new Error('no line or seat');

    host.socket.send(
      JSON.stringify({
        t: 'award',
        entryId: line.id,
        seat: seat.seat,
        outcome: 'right',
        multiplier: 2,
      }),
    );
    const awarded = await nextUnscored(host, (detail) => detail.awarded !== undefined);

    expect(unscoredLine(awarded)?.detail.awarded).toBe(seat.name);
    expect(awarded.room.seats[0]?.score).toBe(seat.score + 2 * line.detail.price);
    expect(awarded.room.feed).toContainEqual(
      expect.objectContaining({
        event: 'verdict',
        detail: expect.objectContaining({ seat: seat.seat, outcome: 'right', multiplier: 2 }),
      }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('gives a question away once, and only by the host', async () => {
    const { host, picker, other } = await racedWonByOther();
    host.socket.send(JSON.stringify({ t: 'give_up' }));
    const skipped = await nextUnscored(host);
    const line = unscoredLine(skipped);
    const seat = skipped.room.seats[0];
    if (!line || !seat) throw new Error('no line or seat');
    const award = {
      t: 'award',
      entryId: line.id,
      seat: seat.seat,
      outcome: 'right',
      multiplier: 1,
    };

    picker.socket.send(JSON.stringify(award));
    host.socket.send(JSON.stringify(award));
    host.socket.send(JSON.stringify(award));
    await nextUnscored(host, (detail) => detail.awarded !== undefined);
    host.socket.send(JSON.stringify({ t: 'chat', text: 'потім' }));
    const after = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'потім'),
    );

    expect(after.room.seats[0]?.score).toBe(seat.score + line.detail.price);
    expect(
      after.room.feed.filter(
        (entry) =>
          entry.event === 'verdict' &&
          entry.detail?.kind === 'verdict' &&
          entry.detail.seat === seat.seat &&
          entry.at >= line.at,
      ),
    ).toHaveLength(1);
    host.close();
    picker.close();
    other.close();
  });
});
