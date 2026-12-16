import { ROOMS_PATH, type RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { resetRooms } from '../store.ts';
import {
  base,
  connect,
  createRoom,
  FIRST_ROUND_CELLS,
  fetchRoomList,
  nextRound,
  openQuestion,
  playCellCorrectly,
  playingRoom,
  racedWonByOther,
  showPicked,
  skipShow,
  useLiveServer,
} from './harness.ts';

useLiveServer();

describe('starting', () => {
  it('only moves when the host says so', async () => {
    const room = await createRoom();
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'start' }));
    // One socket's messages are handled in order: once this line is back, so was the start.
    player.socket.send(JSON.stringify({ t: 'chat', text: 'після старту' }));
    await player.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'після старту'),
    );
    const beforeStart = await fetchRoomList();
    expect(beforeStart.rooms.find((entry) => entry.roomId === room.roomId)?.startedAt).toBeNull();

    host.socket.send(JSON.stringify({ t: 'start' }));
    await host.next('room', (message) => message.room.startedAt !== null);
    const after = await fetchRoomList();

    expect(after.rooms.find((entry) => entry.roomId === room.roomId)?.startedAt).not.toBeNull();
    host.close();
    player.close();
  });

  it('never gives one socket two seats, however often it asks', async () => {
    const room = await createRoom({ players: 4 });
    const client = await connect();

    client.join(room.roomId, 'player');
    await client.next('joined');
    client.join(room.roomId, 'player');
    await new Promise((resolve) => setTimeout(resolve, 60));

    const list = await fetchRoomList();
    expect(list.rooms.find((entry) => entry.roomId === room.roomId)?.players).toBe(1);
    client.close();
  });
});

describe('the board once play begins', () => {
  it('is null until the host starts', async () => {
    const room = await createRoom({ name: 'Ще не почалось' });
    const player = await connect();
    player.join(room.roomId, 'player');

    expect((await player.next('joined')).room.game).toBeNull();
    player.close();
  });

  it('is built from the pack and broadcast to everyone, host included', async () => {
    const room = await createRoom({ name: 'Дошка' });
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'start' }));
    const view = await player.next('room', (message) => message.room.game !== null);

    expect(view.room.game).toMatchObject({ roundIndex: 0, pickerSeat: 1 });
    expect(view.room.game?.rounds.map((round) => round.name)).toEqual(['1', 'FINAL']);
    expect(view.room.game?.rounds[0]?.themes.map((theme) => theme.name)).toEqual([
      'Cinema',
      'Music',
    ]);
    // Nothing is played until somebody actually picks a cell — a later engine step.
    expect(
      view.room.game?.rounds
        .flatMap((round) => round.themes)
        .flatMap((theme) => theme.questions)
        .every((question) => !question.played),
    ).toBe(true);
    host.close();
    player.close();
  });

  it('survives a restart: the same board comes back from disk', async () => {
    const room = await createRoom({ name: 'Перезапуск' });
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'start' }));
    await host.next('room', (message) => message.room.game !== null);
    host.close();
    player.close();

    // Forgets everything held in memory, exactly like the process restarting — the next
    // lookup has to come off disk, the same way it would after a real crash.
    resetRooms();

    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    const view = await watcher.next('joined');

    expect(view.room.game).toMatchObject({ roundIndex: 0, pickerSeat: 1 });
    watcher.close();
  });
});

describe('picking a question', () => {
  it('opens the cell the picker chooses, for the whole table, prompt and all', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));

    await showPicked(host, { themeIndex: 0, questionIndex: 1 });
    const view = await other.next(
      'room',
      (message) => message.room.game?.open?.announcing === false,
    );

    expect(view.room.game?.open).toEqual({
      themeIndex: 0,
      questionIndex: 1,
      kind: 'simple',
      prompt: [
        {
          kind: 'image',
          value: 'i (1).jpg',
          source: 'pack',
          placement: 'screen',
          waitForFinish: true,
        },
        {
          kind: 'audio',
          value: 'theme.mp3',
          source: 'pack',
          placement: 'background',
          waitForFinish: false,
        },
      ],
      announcing: false,
      kindAnnounced: false,
      // A picture, then the clip behind it: the picture is the first of two steps.
      step: 0,
      playback: { playing: true, at: 0, anchoredAt: expect.any(Number), heldSince: null },
      answerPlayback: null,
      stepStartedAt: expect.any(Number),
      stepUntil: expect.any(Number),
      shownAt: expect.any(Number),
      race: null,
      lockedOut: [],
      passed: [],
      falseStartUntil: {},
      wrongLabels: [],
      answers: {},
      verdicts: {},
      thinkDeadline: null,
      pausedAt: null,
      answerDeadline: null,
      reveal: null,
    });
    host.close();
    picker.close();
    other.close();
  });

  it('lets the host open a cell for the picker too', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));

    await showPicked(host, { themeIndex: 0, questionIndex: 2 });
    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );

    expect(view.room.game?.open).toMatchObject({ themeIndex: 0, questionIndex: 2 });
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a pick from anyone who is neither the picker nor the host', async () => {
    const { host, picker, other } = await playingRoom();

    // A refused pick leaves nothing to broadcast, so the only way to see it did nothing is
    // to check that the picker's own, later pick is the one that opens the board.
    other.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 3 }));
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 1 });
    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );

    expect(view.room.game?.open).toMatchObject({ themeIndex: 0, questionIndex: 1 });
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a pick from a watcher, even with nobody seated to hold the turn', async () => {
    const room = await createRoom({ name: 'Порожньо' });
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    await watcher.next('joined');
    host.socket.send(JSON.stringify({ t: 'start' }));
    await watcher.next('room', (message) => message.room.game !== null);
    skipShow(host);

    watcher.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 3 }));

    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 1 });
    const view = await watcher.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );

    expect(view.room.game?.pickerSeat).toBeNull();
    expect(view.room.game?.open).toMatchObject({ themeIndex: 0, questionIndex: 1 });
    host.close();
    watcher.close();
  });

  it('refuses a cell that is already open', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));

    await showPicked(host, { themeIndex: 0, questionIndex: 0 });
    await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );
    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );
    expect(view.room.game?.open).toMatchObject({ themeIndex: 0, questionIndex: 0 });
    host.close();
    picker.close();
    other.close();
  });
});

describe('scores that move, and the next pick', () => {
  // `open === null` alone would match the room's very first broadcast, from before
  // anything was ever picked — every check here also needs something that is only true
  // once a real question has been judged and closed, to avoid matching that stale state.
  const backAtTheBoard = (message: { room: RoomView }) =>
    message.room.game?.open === null &&
    message.room.game.rounds[0]?.themes[0]?.questions[0]?.played === true;

  it('gives the winner the next turn once the host moves on', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    host.socket.send(JSON.stringify({ t: 'continue' }));

    const view = await picker.next('room', backAtTheBoard);

    expect(view.room.game?.pickerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('leaves the previous picker in the turn when a question nobody took closes', async () => {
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
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);
    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    host.socket.send(JSON.stringify({ t: 'continue' }));
    const view = await picker.next('room', backAtTheBoard);

    expect(view.room.game?.pickerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });

  it('only the host may move the game on', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    other.socket.send(JSON.stringify({ t: 'continue' }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    // Nothing broadcasts on a refusal, so the way to see it did nothing is that the
    // question is still open, reveal and all, exactly as the host's own verdict left it.
    await expect(picker.next('room', backAtTheBoard)).rejects.toThrow();
    host.close();
    picker.close();
    other.close();
  });

  it('refuses to move on while the question is still live', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'continue' }));
    // If `continue` had closed the question, arming its buzzers would find none to arm.
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );

    expect(view.room.game?.open).not.toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('giving up on a question', () => {
  it('reveals the answer without a winner, while waiting for a buzz', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'give_up' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('reveals the answer with a winner still waiting to be judged, crediting nobody', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'give_up' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(0);
    expect(view.room.game?.pickerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });

  it('only the host may give up on a question', async () => {
    const { host, picker, other } = await openQuestion();

    other.socket.send(JSON.stringify({ t: 'give_up' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));

    // If the unauthorized give-up had taken effect, the question would already be
    // revealed, and arming its buzzers afterwards would find nothing to arm.
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('refuses once the question is already decided', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'give_up' }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    host.socket.send(JSON.stringify({ t: 'give_up' }));
    host.socket.send(JSON.stringify({ t: 'continue' }));

    const view = await picker.next(
      'room',
      (message) =>
        message.room.game?.open === null &&
        message.room.game.rounds[0]?.themes[0]?.questions[0]?.played === true,
    );
    expect(view.room.game?.open).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

// The sample pack's first round: five Cinema prices, then three Music ones.
describe('round end and the next round', () => {
  it('shows the round’s results once every question is played', async () => {
    const { host, picker, other } = await playingRoom();

    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    const view = await picker.current(
      'room',
      (message) => message.room.game?.show?.step === 'roundEnd',
    );

    expect(view.room.game?.roundIndex).toBe(0);
    expect(view.room.stats[0]?.scoresAfter).toEqual(
      Object.fromEntries(view.room.seats.map((seat) => [seat.seat, seat.score])),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('waits for the host, then moves to the next round, everyone’s «ready» cleared', async () => {
    const { host, picker, other } = await playingRoom();

    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    await picker.current('room', (message) => message.room.game?.show?.step === 'roundEnd');
    picker.socket.send(JSON.stringify({ t: 'ready', ready: true }));
    const readied = await other.next('room', (message) =>
      message.room.seats.some((seat) => seat.ready),
    );
    skipShow(host);
    const view = await picker.next('room', (message) => message.room.game?.roundIndex === 1);

    expect(readied.room.game?.show?.step).toBe('roundEnd');
    expect(view.room.seats.every((seat) => !seat.ready)).toBe(true);

    expect(view.room.game?.rounds[1]?.themes.map((theme) => theme.name)).toEqual(['History']);
    expect(view.room.game?.open).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('the game ending', () => {
  it('marks the room ended once the final round has nothing left to play', async () => {
    const { host, picker, other } = await playingRoom();

    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    await nextRound({ host, picker });
    await picker.next('room', (message) => message.room.game?.roundIndex === 1);
    // The sample pack's final round: one theme, one question.
    await playCellCorrectly({ host, picker, other }, 1, { themeIndex: 0, questionIndex: 0 });

    const view = await picker.current('room', (message) => message.room.phase === 'ended');

    expect(view.room.game?.open).toBeNull();
    expect(view.room.game?.rounds[1]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('lets everyone back in to the standings once it has ended — places kept, newcomers watching', async () => {
    const { host, picker, other } = await playingRoom();
    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    await nextRound({ host, picker });
    await picker.next('room', (message) => message.room.game?.roundIndex === 1);
    await playCellCorrectly({ host, picker, other }, 1, { themeIndex: 0, questionIndex: 0 });
    const ended = await picker.current('room', (message) => message.room.phase === 'ended');
    const { token } = await host.current('joined');
    host.close();
    const hostAgain = await connect();
    const stranger = await connect();

    hostAgain.join(ended.room.roomId, 'host', { token });
    stranger.join(ended.room.roomId, 'player');

    const back = await hostAgain.next('joined');
    const watching = await stranger.next('joined');
    expect(back.role).toBe('host');
    expect(back.room.phase).toBe('ended');
    expect(watching.role).toBe('watcher');
    expect(watching.room.phase).toBe('ended');
    hostAgain.close();
    stranger.close();
    picker.close();
    other.close();
  });

  it('still shows the final board rather than dropping the game', async () => {
    const { host, picker, other } = await playingRoom();

    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    await nextRound({ host, picker });
    await picker.next('room', (message) => message.room.game?.roundIndex === 1);
    await playCellCorrectly({ host, picker, other }, 1, { themeIndex: 0, questionIndex: 0 });
    const view = await picker.current('room', (message) => message.room.phase === 'ended');

    const listing = await fetch(`${base}${ROOMS_PATH}/${view.room.roomId}`);
    expect(listing.status).toBe(200);
    host.close();
    picker.close();
    other.close();
  });
});

describe('going to another round', () => {
  it('lets the host move the board to the final and back', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    await picker.next('room', (message) => message.room.game?.roundIndex === 1);
    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 0 }));
    // The room began on round 0 too, so wait for a line said after the jump back.
    host.socket.send(JSON.stringify({ t: 'chat', text: 'back' }));
    const back = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'back'),
    );

    expect(back.room.game?.roundIndex).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player asking to change the round', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.roundIndex).toBe(0);
    host.close();
    picker.close();
    other.close();
  });
});
