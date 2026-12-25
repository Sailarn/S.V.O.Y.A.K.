import { DEFAULT_SOUND_MAP, type RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  everyoneWrites,
  playCellCorrectly,
  playingRoom,
  showPicked,
  useLiveServer,
} from './harness.ts';

useLiveServer();

function isStakeAll(message: { room: RoomView }): boolean {
  return message.room.game?.open?.kind === 'stakeAll';
}

describe('a secret question', () => {
  it('hands the question to another seat, who is then judged normally', async () => {
    const { host, picker, other } = await playingRoom();
    // Cinema's third cell (price 300) is the sample pack's secret question.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 2 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    picker.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const chosen = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );
    expect(chosen.room.game?.open?.race?.winnerSeat).toBe(2);
    expect(chosen.room.game?.open?.answerDeadline).toBeNull();

    // The round runs 100–500 and the pack asks for its lowest or highest: seat 2 takes 500.
    other.socket.send(JSON.stringify({ t: 'choose_price', amount: 500 }));
    const priced = await picker.next(
      'room',
      (message) => message.room.game?.open?.secretPrice?.chosen != null,
    );
    expect(priced.room.game?.open?.answerDeadline).not.toBeNull();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(500);
    host.close();
    picker.close();
    other.close();
  });

  it('closes on a wrong answer instead of reopening for the rest of the table', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 2 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');
    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat != null);
    host.socket.send(JSON.stringify({ t: 'choose_price', amount: 100 }));
    await picker.next('room', (message) => message.room.game?.open?.secretPrice?.chosen != null);

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    // Only the chosen seat is ever locked out — seat 1 never got a turn to try.
    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[2]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a price named by anyone but the answerer or the host', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 2 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');
    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat != null);

    // A refusal broadcasts nothing, so the answerer's own later choice is the one that lands.
    picker.socket.send(JSON.stringify({ t: 'choose_price', amount: 100 }));
    other.socket.send(JSON.stringify({ t: 'choose_price', amount: 500 }));
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.secretPrice?.chosen != null,
    );

    expect(view.room.game?.open?.secretPrice?.chosen).toBe(500);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses to hand the question to the picker themselves', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 2 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    picker.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 1 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));

    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );
    expect(view.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('lets the host choose the answerer on the picker behalf', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 2 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a choice from someone who is neither the picker nor the host', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 2 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    other.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    // arm_buzzers is always refused for a secret question (chooseAnswerer is the only way
    // in) — a genuine no-op here, so a broadcast this predicate matches only ever means
    // the unauthorized choice above changed nothing.
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.race).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

type Joined = Awaited<ReturnType<typeof playingRoom>>;

/** Sets the two seats' scores, then has the picker open Music's first cell (price 100): the
 *  sample pack's stake question, minimum 100. */
async function openAuction(
  { host, picker }: Pick<Joined, 'host' | 'picker'>,
  scores: Record<number, number>,
): Promise<void> {
  for (const [seat, score] of Object.entries(scores)) {
    if (score === 0) continue;
    host.socket.send(JSON.stringify({ t: 'set_score', seat: Number(seat), score }));
    await picker.next('room', ({ room }) =>
      room.seats.some((entry) => entry.seat === Number(seat) && entry.score === score),
    );
  }
  picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 0 }));
  await showPicked(host, { themeIndex: 1, questionIndex: 0 });
  if (scores[1] === 0) return;
  await picker.next('room', (message) => message.room.game?.open?.kind === 'stake');
}

describe('a stake question', () => {
  it('runs the auction between the seated players, crediting the winning bid', async () => {
    const { host, picker, other } = await playingRoom();
    await openAuction({ host, picker }, { 1: 500, 2: 500 });
    picker.socket.send(JSON.stringify({ t: 'bid', amount: 100 }));
    await picker.next('room', (message) => message.room.game?.open?.stake?.highBid === 100);

    other.socket.send(JSON.stringify({ t: 'pass_bid' }));
    const resolved = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );
    expect(resolved.room.game?.open?.race?.winnerSeat).toBe(1);
    expect(resolved.room.game?.open?.stake?.turn).toEqual([1]);

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(600);
    host.close();
    picker.close();
    other.close();
  });

  it("refuses to pass before the picker's own opening bid", async () => {
    const { host, picker, other } = await playingRoom();
    await openAuction({ host, picker }, { 1: 500, 2: 500 });

    picker.socket.send(JSON.stringify({ t: 'pass_bid' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    // If the unauthorized pass had taken effect, the auction would already have a winner
    // (seat 2 left alone), and give_up would have nothing left to reveal.
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.race).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('always costs the bidder the price they won at on a wrong answer, whatever the penalty rule', async () => {
    const { host, picker, other } = await playingRoom({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: true,
        falseStartSeconds: 3,
        penalty: false,
        automatic: false,
        watchersOnlySound: false,
        finalForEveryone: false,
        autoPause: true,
        soundMap: DEFAULT_SOUND_MAP,
      },
    });
    await openAuction({ host, picker }, { 1: 500, 2: 500 });

    picker.socket.send(JSON.stringify({ t: 'bid', amount: 100 }));
    await picker.next('room', (message) => message.room.game?.open?.stake?.highBid === 100);
    other.socket.send(JSON.stringify({ t: 'pass_bid' }));
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat != null);

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(400);
    host.close();
    picker.close();
    other.close();
  });

  it('is won at once when nobody can outbid the first bid, the host making it for the picker', async () => {
    const { host, picker, other } = await playingRoom();
    await openAuction({ host, picker }, { 1: 500, 2: 0 });

    other.socket.send(JSON.stringify({ t: 'skip_waiting' }));
    host.socket.send(JSON.stringify({ t: 'skip_waiting' }));
    const won = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(won.room.game?.open?.race?.winnerSeat).toBe(1);
    expect(won.room.game?.open?.stake?.highBid).toBe(100);
    host.close();
    picker.close();
    other.close();
  });

  it('makes the opening bid for a picker who could bid nothing else, even at 0 points', async () => {
    const { host, picker, other } = await playingRoom();

    await openAuction({ host, picker }, { 1: 0, 2: 500 });
    const opened = await picker.next(
      'room',
      (message) => message.room.game?.open?.stake?.highBid === 100,
    );

    expect(opened.room.game?.open?.stake).toMatchObject({ highBidder: 1, turn: [2, 1] });
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a bid from a seat whose turn it is not', async () => {
    const { host, picker, other } = await playingRoom();
    await openAuction({ host, picker }, { 1: 500, 2: 500 });

    other.socket.send(JSON.stringify({ t: 'bid', amount: 100 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.stake?.highBid).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('a stakeAll question', () => {
  it('starts per-seat judging once both seats have staked, scoring each against its own stake', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'set_score', seat: 2, score: 50 }));
    // A seat can only stake up to its own current score, so give the picker one first —
    // Cinema's first cell (price 100), a plain question.
    await playCellCorrectly({ host, picker, other }, 0, { themeIndex: 0, questionIndex: 0 });
    // Music's second cell (price 200) is the sample pack's stakeAll question.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 1, questionIndex: 1 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stakeAll');

    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 100 }));
    const oneStaked = await picker.next(
      'room',
      (message) => Object.keys(message.room.game?.open?.stakeAll?.stakes ?? {}).length === 1,
    );
    expect(oneStaked.room.game?.open?.allAnswer).toBeUndefined();

    other.socket.send(JSON.stringify({ t: 'set_stake', amount: 0 }));
    await picker.next('room', (message) => message.room.game?.open?.allAnswer != null);
    await everyoneWrites({ host, picker, other }, isStakeAll);

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, outcome: 'wrong' }));
    const view = await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.kind === 'stakeAll' && message.room.game.open.reveal != null,
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(200);
    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(50);
    host.close();
    picker.close();
    other.close();
  });

  it('always costs the seat its own stake on a wrong answer, whatever the penalty rule', async () => {
    const { host, picker, other } = await playingRoom({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: true,
        falseStartSeconds: 3,
        penalty: false,
        automatic: false,
        watchersOnlySound: false,
        finalForEveryone: false,
        autoPause: true,
        soundMap: DEFAULT_SOUND_MAP,
      },
    });
    await playCellCorrectly({ host, picker, other }, 0, { themeIndex: 0, questionIndex: 0 });
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 1, questionIndex: 1 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stakeAll');
    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 100 }));
    await picker.next('room', (message) => message.room.game?.open?.allAnswer != null);
    await everyoneWrites({ host, picker, other }, isStakeAll);

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'wrong' }));
    host.socket.send(JSON.stringify({ t: 'finish_answers' }));
    const view = await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.kind === 'stakeAll' && message.room.game.open.reveal != null,
    );

    // The picker had 100 from the earlier question; staking it all and losing leaves 0,
    // even though this room plays without the penalty rule.
    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('asks nobody without points for a stake: 0 is put down, and they answer all the same', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 1, questionIndex: 1 });
    const view = await picker.next('room', (message) => message.room.game?.open?.allAnswer != null);

    expect(view.room.game?.open?.stakeAll?.pending).toEqual([]);
    expect(view.room.game?.open?.allAnswer?.pending).toEqual([1, 2]);
    host.close();
    picker.close();
    other.close();
  });

  it('never lets the host stake on a player behalf', async () => {
    const { host, picker, other } = await playingRoom();
    for (const seat of [1, 2]) {
      host.socket.send(JSON.stringify({ t: 'set_score', seat, score: 500 }));
    }
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 1, questionIndex: 1 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stakeAll');

    host.socket.send(JSON.stringify({ t: 'set_stake', amount: 300 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    // If the host's stake had taken effect, seat 1 would already be out of `pending`.
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.stakeAll?.pending.slice().sort()).toEqual([1, 2]);
    host.close();
    picker.close();
    other.close();
  });
});

describe('what a player may see of the others', () => {
  it("never sends a player another seat's stake before the host judges it", async () => {
    const { host, picker, other } = await playingRoom();
    for (const seat of [1, 2]) {
      host.socket.send(JSON.stringify({ t: 'set_score', seat, score: 500 }));
    }
    // Music's second cell (price 200) is the sample pack's stakeAll question.
    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 1, questionIndex: 1 });
    await other.next('room', (message) => message.room.game?.open?.kind === 'stakeAll');

    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 300 }));
    const hostView = await host.next(
      'room',
      (message) => message.room.game?.open?.stakeAll?.stakes[1] !== undefined,
    );
    other.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const otherView = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(hostView.room.game?.open?.stakeAll?.stakes).toEqual({ 1: 300 });
    expect(otherView.room.game?.open?.stakeAll?.stakes).toEqual({});
    host.close();
    picker.close();
    other.close();
  });
});
