import { RoomGone } from '@svoyak/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pack, pickShown } from '../game/fixture.ts';
import { pickQuestion } from '../game/pick.ts';
import { armBuzzers } from '../game/race.ts';
import { startGameRecord } from '../game/record.ts';
import { judgeAnswer } from '../game/verdict.ts';
import { REQUEST, roomWith } from '../roomFixture.ts';
import { remember, removeRoom } from '../store.ts';
import { dueMove, syncAutoClock } from './autoClock.ts';

const SEATS = [1, 2];
const CELL = { themeIndex: 0, questionIndex: 0 };

function automaticRoom(automatic = true) {
  const room = roomWith([], { rules: { ...REQUEST.rules, automatic } });
  room.game = startGameRecord(pack, SEATS);
  return room;
}

describe('the automatic game', () => {
  it('moves nothing in a game the host drives', () => {
    const room = automaticRoom(false);
    if (room.game) pickQuestion(room.game, pack, CELL, SEATS, 0);

    expect(dueMove(room, 0)).toBeNull();
  });

  it("moves on from a picked cell's theme and price after a moment", () => {
    const room = automaticRoom();
    if (room.game) pickQuestion(room.game, pack, CELL, SEATS, 0);

    expect(dueMove(room, 0)).toMatchObject({ key: 'announce:0:0:0:false', delayMs: 3_000 });
  });

  it('opens the buzzers once the content has played through', () => {
    const room = automaticRoom();
    if (room.game) pickShown(room.game, pack, CELL, SEATS, 0);

    expect(dueMove(room, 0)).toMatchObject({ key: 'arm:0:0:0:0', delayMs: 1_000 });
  });

  it("ends the question unanswered when the table's time runs out", () => {
    const room = automaticRoom();
    if (room.game) {
      pickShown(room.game, pack, CELL, SEATS, 0);
      armBuzzers(room.game, 25, 1_000);
    }

    expect(dueMove(room, 1_000)).toMatchObject({ delayMs: 25_000 });
  });

  it('goes back to the board once the answer has been seen — not while an appeal is voted on', () => {
    const room = automaticRoom();
    const game = room.game;
    if (!game) return;
    pickShown(game, pack, CELL, SEATS, 0);
    armBuzzers(game, 25, 1_000);
    if (game.open?.race) game.open.race.winnerSeat = 1;
    judgeAnswer(game, pack, SEATS, { outcome: 'right' });

    expect(dueMove(room, 0)).toMatchObject({ key: 'continue:0:0:0', delayMs: 8_000 });
    if (game.open) {
      game.open.appeal = {
        kind: 'mine',
        by: 2,
        about: 2,
        answer: null,
        voters: [1],
        votes: {},
        fixed: { right: 1, wrong: 1 },
        deadline: 30_000,
      };
    }
    expect(dueMove(room, 0)).toBeNull();
  });

  it('waits while the game is paused', () => {
    const room = automaticRoom();
    if (room.game) {
      pickQuestion(room.game, pack, CELL, SEATS, 0);
      room.game.pausedSince = 0;
    }

    expect(dueMove(room, 0)).toBeNull();
  });
});

describe("the automatic game's timer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** An automatic room the store holds, a cell picked and its theme and price up. */
  function announcing() {
    vi.useFakeTimers();
    const room = automaticRoom();
    if (room.game) pickQuestion(room.game, pack, CELL, SEATS, Date.now());
    remember(room);
    return room;
  }

  it('makes the move once its moment has passed, not before', async () => {
    const room = announcing();

    syncAutoClock(room);
    await vi.advanceTimersByTimeAsync(2_999);
    const before = room.game?.open?.announcing;
    await vi.advanceTimersByTimeAsync(1);

    expect(before).toBe(true);
    expect(room.game?.open?.announcing).toBe(false);
  });

  it('times a moment once, however often the room changes meanwhile', async () => {
    const room = announcing();

    syncAutoClock(room);
    await vi.advanceTimersByTimeAsync(2_000);
    syncAutoClock(room);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(room.game?.open?.announcing).toBe(false);
  });

  it('moves nothing in a room removed while its move waited', async () => {
    const room = announcing();

    syncAutoClock(room);
    removeRoom(room.roomId, RoomGone.host);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(room.game?.open?.announcing).toBe(true);
  });
});
