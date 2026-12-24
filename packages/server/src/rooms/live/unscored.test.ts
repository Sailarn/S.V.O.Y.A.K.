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

describe('giving points for a question that is over', () => {
  /** A question skipped, its heading, and the first seat, who has no line under it. */
  async function skippedQuestion() {
    const table = await racedWonByOther();
    table.host.socket.send(JSON.stringify({ t: 'give_up' }));
    const { room } = await nextUnscored(table.host);
    const heading = room.feed.find((entry) => entry.detail?.kind === 'question');
    const seat = room.seats[0];
    if (!heading || !seat) throw new Error('no heading or seat');
    const award = {
      t: 'award',
      entryId: heading.id,
      seat: seat.seat,
      outcome: 'right',
      delta: 250,
    };
    return { ...table, heading, seat, award };
  }

  it('scores what the host typed, as a line of its own under the heading', async () => {
    const { host, picker, other, heading, seat, award } = await skippedQuestion();

    host.socket.send(JSON.stringify(award));
    const { room } = await host.next(
      'room',
      (message) => message.room.seats[0]?.score === seat.score + 250,
    );

    expect(room.feed).toContainEqual(
      expect.objectContaining({
        event: 'verdict',
        question: heading.id,
        detail: expect.objectContaining({ seat: seat.seat, outcome: 'right', given: true }),
      }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('gives a player points once, and only by the host', async () => {
    const { host, picker, other, seat, award } = await skippedQuestion();

    picker.socket.send(JSON.stringify(award));
    host.socket.send(JSON.stringify(award));
    host.socket.send(JSON.stringify(award));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'потім' }));
    const after = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'потім'),
    );

    expect(after.room.seats[0]?.score).toBe(seat.score + 250);
    expect(after.room.feed.filter((entry) => entry.detail?.kind === 'verdict')).toHaveLength(1);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses while the question is still played', async () => {
    const { host, picker, other } = await racedWonByOther();
    host.socket.send(JSON.stringify({ t: 'chat', text: 'зараз' }));
    const { room } = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'зараз'),
    );
    const heading = room.feed.find((entry) => entry.detail?.kind === 'question');

    host.socket.send(
      JSON.stringify({ t: 'award', entryId: heading?.id, seat: 1, outcome: 'right', delta: 100 }),
    );
    host.socket.send(JSON.stringify({ t: 'chat', text: 'потім' }));
    const after = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'потім'),
    );

    expect(heading?.detail).toMatchObject({ price: expect.any(Number) });
    expect(after.room.feed.some((entry) => entry.detail?.kind === 'verdict')).toBe(false);
    host.close();
    picker.close();
    other.close();
  });
});
