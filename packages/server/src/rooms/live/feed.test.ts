import { describe, expect, it } from 'vitest';
import {
  FIRST_ROUND_CELLS,
  nextRound,
  playCellCorrectly,
  playingRoom,
  racedWonByOther,
  useLiveServer,
} from './harness.ts';

useLiveServer();

describe('the feed tells what happened', () => {
  it('records a right verdict: who, the change, the score before, the theme and the price', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'verdict'),
    );

    expect(view.room.feed.find((entry) => entry.event === 'verdict')?.detail).toEqual({
      kind: 'verdict',
      subject: 'Оксана',
      seat: 2,
      questionKind: 'simple',
      round: 0,
      outcome: 'right',
      before: 0,
      delta: 100,
      multiplier: 1,
      theme: 'Cinema',
      price: 100,
    });
    host.close();
    picker.close();
    other.close();
  });

  it('records a wrong verdict with what it cost', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'wrong' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'verdict'),
    );

    expect(view.room.feed.find((entry) => entry.event === 'verdict')?.detail).toMatchObject({
      outcome: 'wrong',
      delta: -100,
    });
    host.close();
    picker.close();
    other.close();
  });

  it('says so when the host moves the board to another round', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'roundJumped'),
    );

    expect(view.room.feed.find((entry) => entry.event === 'roundJumped')?.detail).toEqual({
      kind: 'round',
      number: 2,
      name: 'FINAL',
    });
    host.close();
    picker.close();
    other.close();
  });

  it('says so when a round runs out and the next one starts', async () => {
    const players = await playingRoom();
    for (const cell of FIRST_ROUND_CELLS) await playCellCorrectly(players, 0, cell);
    await nextRound(players);

    const view = await players.picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'roundStarted'),
    );

    expect(view.room.feed.find((entry) => entry.event === 'roundStarted')?.detail).toEqual({
      kind: 'round',
      number: 2,
      name: 'FINAL',
    });
    players.host.close();
    players.picker.close();
    players.other.close();
  });

  it("says so when the host switches media sound to watchers' screens only", async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { watchersOnlySound: true } }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'mediaSoundChanged'),
    );

    expect(view.room.feed.find((entry) => entry.event === 'mediaSoundChanged')?.detail).toEqual({
      kind: 'switch',
      on: true,
    });
    host.close();
    picker.close();
    other.close();
  });

  it('says so when the host changes the false-start lock mid-game', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'set_live_rules', rules: { falseStartSeconds: 5 } }));
    const view = await picker.next('room', (message) => message.room.rules.falseStartSeconds === 5);

    expect(view.room.feed.find((entry) => entry.event === 'falseStartChanged')?.detail).toEqual({
      kind: 'falseStart',
      on: true,
      seconds: 5,
    });
    host.close();
    picker.close();
    other.close();
  });
});

describe('the feed on the wire', () => {
  it('carries only the lines new since the last update, never the whole feed again', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'chat', text: 'перший' }));
    await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'перший'),
    );

    host.socket.send(JSON.stringify({ t: 'chat', text: 'другий' }));
    await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'другий'),
    );

    const last = picker.wire.findLast(
      (message) => message.t === 'room' || message.t === 'room_patch',
    );
    expect(
      (last?.t === 'room' || last?.t === 'room_patch') && last.feed.map((entry) => entry.text),
    ).toEqual(['другий']);
    host.close();
    picker.close();
    other.close();
  });

  it('carries only what changed in the room, not the whole room again', async () => {
    const { host, picker, other } = await playingRoom();
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    await picker.next('room', (message) => message.room.game?.pausedSince != null);

    const last = picker.wire.findLast((message) => message.t === 'room_patch');
    const whole = picker.wire.find((message) => message.t === 'joined');

    expect(last?.t === 'room_patch' && last.ops.length).toBeGreaterThan(0);
    expect(JSON.stringify(last).length).toBeLessThan(JSON.stringify(whole).length / 5);
    host.close();
    picker.close();
    other.close();
  });

  it('sends the whole room again to a screen that asks', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'resync' }));
    const again = await picker.next('room', () => true);

    expect(picker.wire.at(-1)?.t).toBe('room');
    expect(again.room.game).not.toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});
