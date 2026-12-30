import type { RoomView } from '@svoyak/protocol';
import { beforeAll, describe, expect, it } from 'vitest';
import { importXmlPack, playingRoom, showPicked, skipSteps, useLiveServer } from './harness.ts';

useLiveServer();

// Picture-point questions: the right spot in the middle of a square picture, 5% each way; the
// same for everyone; and one whose answer does not name the picture's ratio.
const POINTS_XML = `<?xml version="1.0" encoding="utf-8"?>
<package name="Points" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <rounds>
    <round name="1">
      <themes>
        <theme name="Maps">
          <questions>
            <question price="100"><params><param name="question" type="content"><item type="image" isRef="True">map.png</item></param><param name="answerType">point</param><param name="answerDeviation">0.05</param></params><right><answer>0.5,0.5,1</answer></right></question>
            <question price="200" type="forAll"><params><param name="question" type="content"><item type="image" isRef="True">map.png</item></param><param name="answerType">point</param><param name="answerDeviation">0.05</param></params><right><answer>0.5,0.5,1</answer></right></question>
            <question price="300"><params><param name="question" type="content"><item type="image" isRef="True">map.png</item></param><param name="answerType">point</param><param name="answerDeviation">0.05</param></params><right><answer>0.5,0.5</answer></right></question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>`;

const CELL = { themeIndex: 0, questionIndex: 0 };
const EVERYONE_CELL = { themeIndex: 0, questionIndex: 1 };
const NO_RATIO_CELL = { themeIndex: 0, questionIndex: 2 };

let pointsPackId: string;
beforeAll(async () => {
  pointsPackId = await importXmlPack(POINTS_XML);
});

type Room = { room: RoomView };

const scoreOf = (message: Room, seat: number) =>
  message.room.seats.find((entry) => entry.seat === seat)?.score;

/** The point question open, its race won by seat 1 — the picker. */
async function pickerHoldsTheFloor(cell = CELL) {
  const players = await playingRoom({ packId: pointsPackId });
  const { host, picker } = players;
  picker.socket.send(JSON.stringify({ t: 'pick', ...cell }));
  await showPicked(host, cell);
  host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
  const armed = await picker.next('room', (message) => message.room.game?.open?.race != null);
  picker.socket.send(JSON.stringify({ t: 'buzz', at: armed.room.game?.open?.race?.openedAt }));
  await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);
  return players;
}

describe('a picture-point question', () => {
  it('opens with its tolerance, no taps yet, and no answer read out', async () => {
    const { host, picker, other } = await pickerHoldsTheFloor();

    const view = await picker.current('room');

    expect(view.room.game?.open?.point?.taps).toEqual([]);
    expect(view.room.game?.open?.pointBroken).toBeUndefined();
    host.close();
    picker.close();
    other.close();
  });

  it('judges a tap close enough right at once, scoring and revealing', async () => {
    const { host, picker, other } = await pickerHoldsTheFloor();

    picker.socket.send(JSON.stringify({ t: 'point_answer', x: 0.5, y: 0.52 }));
    const revealed = await picker.next(
      'room',
      (message) => message.room.game?.open?.reveal != null,
    );

    expect(scoreOf(revealed, 1)).toBe(100);
    expect(revealed.room.game?.open?.point?.taps).toEqual([
      { seat: 1, x: 0.5, y: 0.52, right: true },
    ]);
    host.close();
    picker.close();
    other.close();
  });

  it('is judged by a true circle on a wide picture whose ratio only the tap names', async () => {
    const { host, picker, other } = await pickerHoldsTheFloor(NO_RATIO_CELL);

    // 0.08 of the height of a picture twice as wide as high: 0.04 of its width.
    picker.socket.send(JSON.stringify({ t: 'point_answer', x: 0.5, y: 0.58, ratio: 2 }));
    const revealed = await picker.next(
      'room',
      (message) => message.room.game?.open?.reveal != null,
    );

    expect(scoreOf(revealed, 1)).toBe(300);
    host.close();
    picker.close();
    other.close();
  });

  it('marks a tap too far off wrong, and the buzzers open again for the others', async () => {
    const { host, picker, other } = await pickerHoldsTheFloor();

    picker.socket.send(JSON.stringify({ t: 'point_answer', x: 0.9, y: 0.9 }));
    const judged = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(scoreOf(judged, 1)).toBe(-100);
    expect(judged.room.game?.open?.lockedOut).toEqual([1]);
    expect(judged.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('hears no tap from a seat that does not hold the floor', async () => {
    const { host, picker, other } = await pickerHoldsTheFloor();

    other.socket.send(JSON.stringify({ t: 'point_answer', x: 0.5, y: 0.5 }));
    picker.socket.send(JSON.stringify({ t: 'point_answer', x: 0.9, y: 0.9 }));
    const judged = await picker.next(
      'room',
      (message) => message.room.game?.open?.point?.taps.length === 1,
    );

    expect(judged.room.game?.open?.point?.taps[0]?.seat).toBe(1);
    expect(scoreOf(judged, 2)).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('for everyone: keeps each seat’s tap until the host checks them all at once', async () => {
    const { host, picker, other } = await playingRoom({ packId: pointsPackId });
    picker.socket.send(JSON.stringify({ t: 'pick', ...EVERYONE_CELL }));
    await showPicked(host, EVERYONE_CELL);
    skipSteps(host);
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    await picker.next('room', (message) => message.room.game?.open?.answerDeadline != null);

    picker.socket.send(JSON.stringify({ t: 'point_answer', x: 0.51, y: 0.5 }));
    other.socket.send(JSON.stringify({ t: 'point_answer', x: 0.1, y: 0.1 }));
    await host.next(
      'room',
      (message) => Object.keys(message.room.game?.open?.answers ?? {}).length === 2,
    );
    host.socket.send(JSON.stringify({ t: 'judge_points' }));
    const judged = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(scoreOf(judged, 1)).toBe(200);
    expect(scoreOf(judged, 2)).toBe(-200);
    host.close();
    picker.close();
    other.close();
  });
});
