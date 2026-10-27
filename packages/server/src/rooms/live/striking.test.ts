import type { RoomView } from '@svoyak/protocol';
import { beforeAll, describe, expect, it } from 'vitest';
import { importXmlPack, playingRoom, useLiveServer } from './harness.ts';

useLiveServer();

const QUESTION = `<params><param name="question" type="content"><item>Q</item></param></params><right><answer>A</answer></right>`;
const finalTheme = (name: string) =>
  `<theme name="${name}"><questions><question price="0">${QUESTION}</question></questions></theme>`;

// A first round to start on, and a final of three themes: two strikes leave one to play.
const STRIKING_XML = `<?xml version="1.0" encoding="utf-8"?>
<package name="Striking" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <rounds>
    <round name="1"><themes><theme name="Warm-up"><questions><question price="100">${QUESTION}</question></questions></theme></themes></round>
    <round name="FINAL" type="final"><themes>${finalTheme('First')}${finalTheme('Second')}${finalTheme('Third')}</themes></round>
  </rounds>
</package>`;

let strikingPackId: string;
beforeAll(async () => {
  strikingPackId = await importXmlPack(STRIKING_XML);
});

type Room = { room: RoomView };

function strikersAre(seats: number[]) {
  return (message: Room) =>
    message.room.game?.roundIndex === 1 &&
    JSON.stringify(message.room.game.final?.strikers) === JSON.stringify(seats);
}

function struck(themeIndex: number) {
  return (message: Room) =>
    message.room.game?.rounds[1]?.themes[themeIndex]?.questions.every((cell) => cell.played) ===
    true;
}

/** Seats 1 and 2 at the given scores, with the board moved to the final. */
async function atTheFinal(scores: { first: number; second: number }) {
  const players = await playingRoom({ packId: strikingPackId });
  const { host } = players;
  host.socket.send(JSON.stringify({ t: 'set_score', seat: 1, score: scores.first }));
  host.socket.send(JSON.stringify({ t: 'set_score', seat: 2, score: scores.second }));
  host.socket.send(JSON.stringify({ t: 'jump_to_round', roundIndex: 1 }));
  return players;
}

describe("striking the final's themes", () => {
  it('lets the finalist whose turn it is strike, the lower score first, and names the theme', async () => {
    const { host, picker, other } = await atTheFinal({ first: 500, second: 300 });
    await picker.next('room', strikersAre([2]));

    picker.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 0 }));
    other.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 1 }));
    const afterStrike = await picker.next('room', strikersAre([1]));

    expect(struck(0)(afterStrike)).toBe(false);
    expect(struck(1)(afterStrike)).toBe(true);
    expect(afterStrike.room.feed).toContainEqual(
      expect.objectContaining({
        event: 'themeStruck',
        detail: expect.objectContaining({ theme: 'Second' }),
      }),
    );
    host.close();
    picker.close();
    other.close();
  });

  it('opens the theme left, for both finalists to stake, after the last strike', async () => {
    const { host, picker, other } = await atTheFinal({ first: 500, second: 300 });
    await picker.next('room', strikersAre([2]));

    other.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 0 }));
    await picker.next('room', strikersAre([1]));
    picker.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 2 }));
    const opened = await picker.next('room', (message) => message.room.game?.open != null);

    expect(opened.room.game?.open?.themeIndex).toBe(1);
    expect(opened.room.game?.open?.kind).toBe('stakeAll');
    expect(opened.room.game?.open?.stakeAll?.seats).toEqual([1, 2]);
    host.close();
    picker.close();
    other.close();
  });

  it('lets the host strike for whoever has the turn, but never a theme already struck', async () => {
    const { host, picker, other } = await atTheFinal({ first: 500, second: 300 });
    await picker.next('room', strikersAre([2]));

    host.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 0 }));
    await picker.next('room', strikersAre([1]));
    picker.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 0 }));
    host.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 2 }));
    const opened = await picker.next('room', (message) => message.room.game?.open != null);

    expect(opened.room.game?.open?.themeIndex).toBe(1);
    host.close();
    picker.close();
    other.close();
  });

  it('waits on the host to settle a turn shared by finalists tied on score', async () => {
    const { host, picker, other } = await atTheFinal({ first: 300, second: 300 });
    await picker.next('room', strikersAre([1, 2]));

    picker.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 0 }));
    other.socket.send(JSON.stringify({ t: 'choose_striker', seat: 2 }));
    host.socket.send(JSON.stringify({ t: 'choose_striker', seat: 2 }));
    const settled = await picker.next('room', strikersAre([2]));

    expect(struck(0)(settled)).toBe(false);
    other.socket.send(JSON.stringify({ t: 'strike_theme', themeIndex: 0 }));
    const afterStrike = await picker.next('room', strikersAre([1]));
    expect(struck(0)(afterStrike)).toBe(true);
    host.close();
    picker.close();
    other.close();
  });
});
