import { type CreateRoom, DEFAULT_SOUND_MAP } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import {
  everyoneWrites,
  openQuestion,
  playingRoom,
  racedWonByOther,
  showPicked,
  TEST_RULES,
  useLiveServer,
} from './harness.ts';

useLiveServer();

describe("the host's verdict", () => {
  it('only the host may judge', async () => {
    const { host, picker, other } = await racedWonByOther();

    other.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));

    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    // If the unauthorized "correct" verdict had taken effect, the question would already
    // be closed and revealed — a right verdict always closes it — and the host's own,
    // later wrong verdict would have nothing left to judge.
    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.open?.reveal).toBeNull();
    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-100);
    host.close();
    picker.close();
    other.close();
  });

  it('scores the winner and reveals the answer on a right verdict', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(100);
    expect(view.room.game?.open?.reveal).toEqual({ right: ['Inception'], content: [] });
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('applies the penalty and reopens the buzzers on a wrong verdict, with others left to try', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-100);
    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.open?.race).toBeNull();
    expect(view.room.game?.open?.reveal).toBeNull();
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(false);
    host.close();
    picker.close();
    other.close();
  });

  it('closes the question on a wrong verdict the host closes it with, others left or not', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong', close: true }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-100);
    expect(view.room.game?.open?.race?.winnerSeat).toBe(2);
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    expect(view.room.feed).toContainEqual(
      expect.objectContaining({
        event: 'unscored',
        detail: expect.objectContaining({ ending: 'wrong' }),
      }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('does not penalize a wrong verdict when the room disables the rule', async () => {
    const { host, picker, other } = await racedWonByOther({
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

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('closes the question, revealed, once every seated player has tried and failed', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    await picker.next('room', (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0);

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) =>
        message.room.game?.open != null &&
        message.room.game.open.race !== null &&
        message.room.game.open.lockedOut.length > 0,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;
    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    // Only the picker (seat 1) can win this second race, with seat 2 locked out.
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.game?.open?.lockedOut.slice().sort()).toEqual([1, 2]);
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });
});

describe('a question already decided', () => {
  it('scores a verdict pressed twice only once', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    await new Promise((resolve) => setTimeout(resolve, 100));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(100);
    host.close();
    picker.close();
    other.close();
  });

  it('never gives the floor to a buzz that arrives after the host gave up', async () => {
    const { host, picker, other } = await openQuestion();
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next('room', (message) => message.room.game?.open?.race != null);
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;
    host.socket.send(JSON.stringify({ t: 'give_up' }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('a noRisk question', () => {
  // Cinema's fourth cell (price 400) is the sample pack's noRisk question.
  const NO_RISK = { themeIndex: 0, questionIndex: 3 };
  const isNoRisk = (message: { room: { game: { open: { kind: string } | null } | null } }) =>
    message.room.game?.open?.kind === 'noRisk';

  it("is the picker's own: no race, their answer clock running once it is shown", async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', ...NO_RISK }));
    await showPicked(host, NO_RISK);
    const view = await picker.next(
      'room',
      (message) => isNoRisk(message) && message.room.game?.open?.answerDeadline != null,
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBe(1);
    expect(view.room.game?.open?.thinkDeadline).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('pays double on a right verdict', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', ...NO_RISK }));
    await showPicked(host, NO_RISK);

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const view = await picker.next(
      'room',
      (message) => isNoRisk(message) && message.room.game?.open?.reveal != null,
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(800);
    host.close();
    picker.close();
    other.close();
  });

  it('costs nothing on a wrong verdict, even with the room penalty on, and ends there', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', ...NO_RISK }));
    await showPicked(host, NO_RISK);

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const view = await picker.next(
      'room',
      (message) => isNoRisk(message) && message.room.game?.open?.reveal != null,
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    expect(view.room.game?.pickerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });
});

describe('selecting an answer', () => {
  /** `playingRoom`, with the picker having won the buzzer race on Music's third cell — the
   *  sample pack's lettered-options question: A Cello, B Flute, C Drum, right answer A. */
  async function racedOnOptionsQuestion(overrides: Partial<CreateRoom> = {}) {
    const players = await playingRoom(overrides);
    players.host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 2 }));
    await showPicked(players.host, { themeIndex: 1, questionIndex: 2 });
    await players.picker.next('room', (message) => message.room.game?.open?.options != null);

    players.host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await players.picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;
    players.picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    await players.picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);
    return players;
  }

  it('judges a right pick automatically, scoring and revealing', async () => {
    const { host, picker, other } = await racedOnOptionsQuestion();

    picker.socket.send(JSON.stringify({ t: 'select_answer', label: 'A' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(300);
    expect(view.room.game?.open?.reveal).toEqual({ right: ['A'], content: [] });
    host.close();
    picker.close();
    other.close();
  });

  it('marks a wrong pick, penalizes it, and reopens the buzzers for whoever is left', async () => {
    const { host, picker, other } = await racedOnOptionsQuestion();

    picker.socket.send(JSON.stringify({ t: 'select_answer', label: 'B' }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(-300);
    expect(view.room.game?.open?.wrongLabels).toEqual(['B']);
    expect(view.room.game?.open?.race).toBeNull();
    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('with the falling price on, plays on for less, the feed keeping what each played for', async () => {
    const { host, picker, other } = await racedOnOptionsQuestion({
      rules: { ...TEST_RULES, fallingPrice: true },
    });
    picker.socket.send(JSON.stringify({ t: 'select_answer', label: 'B' }));
    await host.next('room', (message) => message.room.game?.open?.priceDrops === 1);

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await other.next(
      'room',
      (message) =>
        message.room.game?.open?.priceDrops === 1 && message.room.game.open.race !== null,
    );
    const at = armed.room.game?.open?.race?.openedAt ?? 0;
    other.socket.send(JSON.stringify({ t: 'buzz', at }));
    await other.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 2);
    other.socket.send(JSON.stringify({ t: 'select_answer', label: 'A' }));
    const { room } = await other.next('room', (message) => message.room.game?.open?.reveal != null);

    // Three choices: one gone takes a third of the 300.
    expect(room.seats.map((seat) => seat.score)).toEqual([-300, 200]);
    const played = room.feed.flatMap(({ detail }) =>
      detail?.kind === 'verdict' || detail?.kind === 'question' ? [detail.price] : [],
    );
    expect(played).toEqual([300, 300, 200]);
    host.close();
    picker.close();
    other.close();
  });

  it('only the seat currently holding the floor may pick', async () => {
    const { host, picker, other } = await racedOnOptionsQuestion();

    other.socket.send(JSON.stringify({ t: 'select_answer', label: 'B' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    picker.socket.send(JSON.stringify({ t: 'select_answer', label: 'A' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    // If the unauthorized wrong pick had taken effect, seat 2 would already be locked out
    // and 'B' would already be marked — neither happened, only the picker's own right one.
    expect(view.room.game?.open?.lockedOut).toEqual([]);
    expect(view.room.game?.open?.wrongLabels).toEqual([]);
    expect(view.room.game?.open?.reveal).toEqual({ right: ['A'], content: [] });
    host.close();
    picker.close();
    other.close();
  });
});

describe('a forAll question', () => {
  async function forAllWritten() {
    const table = await playingRoom();
    // Cinema's fifth cell (price 500) is the sample pack's forAll question.
    table.picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await showPicked(table.host, { themeIndex: 0, questionIndex: 4 });
    await table.picker.next('room', (message) => message.room.game?.open?.kind === 'forAll');
    await everyoneWrites(table);
    return table;
  }

  it("keeps the host's mark from the table, scoring nothing yet", async () => {
    const { host, picker, other } = await forAllWritten();

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    const hostView = await host.next(
      'room',
      (message) => message.room.game?.open?.allAnswer?.marks?.[1] != null,
    );
    // The writing's end comes after the mark, so the table's view of it is the newer one.
    host.socket.send(JSON.stringify({ t: 'end_writing' }));
    const view = await picker.next('room', (message) => {
      const deadline = message.room.game?.open?.answerDeadline;
      return deadline != null && deadline <= Date.now();
    });

    expect(hostView.room.game?.open?.allAnswer?.marks).toEqual({
      1: { outcome: 'right', multiplier: 1 },
    });
    expect(view.room.game?.open?.allAnswer).toEqual({ pending: [1, 2] });
    expect(view.room.game?.open?.reveal).toBeNull();
    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('reveals and scores each seat once every seated player has a mark', async () => {
    const { host, picker, other } = await forAllWritten();

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, outcome: 'wrong' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(500);
    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-500);
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[4]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it("sums up on the host's word, a seat without a mark wrong", async () => {
    const { host, picker, other } = await forAllWritten();

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'finish_answers' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(500);
    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-500);
    host.close();
    picker.close();
    other.close();
  });

  it("ends the writing on the host's word, keeping the question on", async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 4 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'forAll');
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const writing = await picker.next(
      'room',
      (message) => message.room.game?.open?.answerDeadline != null,
    );
    const clock = writing.room.game?.open?.answerDeadline ?? 0;

    host.socket.send(JSON.stringify({ t: 'end_writing' }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.answerDeadline ?? clock) < clock,
    );

    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('only the host may judge a seat', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 4 });
    await picker.next('room', (message) => message.room.game?.open?.kind === 'forAll');

    other.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    // If the unauthorized verdict had taken effect, seat 1 would already be out of
    // `pending`, but give_up reveals regardless — check the score stayed at zero instead.
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });
});

describe('the multiplier on a verdict', () => {
  it('scores a right answer at the multiplier the host set', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right', multiplier: 2 }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(200);
    expect(view.room.feed.find((entry) => entry.event === 'verdict')?.detail).toMatchObject({
      delta: 200,
      multiplier: 2,
    });
    host.close();
    picker.close();
    other.close();
  });

  it('costs a wrong answer at the multiplier too', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong', multiplier: 0.5 }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'verdict'),
    );

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-50);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a multiplier the pad does not offer', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right', multiplier: 10 }));
    // Judging reads the pack first, so give a verdict that would land the time to land.
    await new Promise((resolve) => setTimeout(resolve, 200));
    host.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});
