import { describe, expect, it } from 'vitest';
import { openQuestion, racedWonByOther, useLiveServer } from './harness.ts';

useLiveServer();

describe("a question's shared clip", () => {
  it('follows the host: pause stops it where it is, for everyone', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(
      JSON.stringify({ t: 'control_media', part: 'question', action: 'pause', position: 4 }),
    );
    const view = await other.next(
      'room',
      (message) =>
        message.room.game?.open?.playback.playing === false &&
        message.room.game.open.playback.at === 4,
    );

    expect(view.room.game?.open?.playback).toMatchObject({ playing: false, at: 4 });
    host.close();
    picker.close();
    other.close();
  });

  it('ignores a player trying to control it', async () => {
    const { host, picker, other } = await openQuestion();

    picker.socket.send(
      JSON.stringify({ t: 'control_media', part: 'question', action: 'pause', position: 4 }),
    );
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.playback.playing).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('stops for everyone while the buzzer winner answers', async () => {
    const { host, picker, other } = await racedWonByOther();

    const view = await other.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(view.room.game?.open?.playback.heldSince).not.toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it("starts the answer's own clip the moment the answer is shown", async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
    const view = await other.next(
      'room',
      (message) => message.room.game?.open?.answerPlayback != null,
    );

    expect(view.room.game?.open?.answerPlayback).toMatchObject({ playing: true, at: 0 });
    host.close();
    picker.close();
    other.close();
  });
});
