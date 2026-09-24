import { beforeAll, describe, expect, it } from 'vitest';
import {
  connect,
  createRoom,
  importXmlPack,
  showPicked,
  skipShow,
  useLiveServer,
} from './harness.ts';

useLiveServer();

// One round, one theme: the cat's two variants, both at a fixed price, and one with a theme
// of its own.
const CATS_XML = `<?xml version="1.0" encoding="utf-8"?>
<package name="Cats" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <rounds>
    <round name="1">
      <themes>
        <theme name="Cats">
          <questions>
            <question price="100" type="secretNoQuestion"><params><param name="question" type="content"><item>-</item></param></params><right><answer>A gift</answer></right></question>
            <question price="200" type="secretPublicPrice"><params><param name="question" type="content"><item>Q</item></param><param name="theme">Birds</param></params><right><answer>A</answer></right></question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>`;

let catsPackId: string;
beforeAll(async () => {
  catsPackId = await importXmlPack(CATS_XML);
});

async function catsTable() {
  const room = await createRoom({ name: 'Коти', players: 3, packId: catsPackId });
  const host = await connect();
  host.join(room.roomId, 'host');
  await host.next('joined');
  const picker = await connect();
  picker.join(room.roomId, 'player');
  await picker.next('joined');
  const other = await connect();
  other.join(room.roomId, 'player');
  await other.next('joined');
  host.socket.send(JSON.stringify({ t: 'start' }));
  await picker.next('room', (message) => message.room.game != null);
  skipShow(host);
  await picker.next(
    'room',
    (message) => message.room.game != null && message.room.game.show === null,
  );
  return { host, picker, other };
}

describe("the cat's variants", () => {
  it('gives the receiver of a cat with no question its price at once, and shows the answer', async () => {
    const { host, picker, other } = await catsTable();

    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 0 });
    picker.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const view = await other.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(100);
    expect(view.room.game?.open?.answerDeadline).toBeNull();
    expect(view.room.game?.open?.reveal?.right).toEqual(['A gift']);
    host.close();
    picker.close();
    other.close();
  });

  it('hands a public-price cat over like any other, under its own theme', async () => {
    const { host, picker, other } = await catsTable();

    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 1 });
    picker.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const view = await other.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat === 2,
    );

    expect(view.room.game?.open).toMatchObject({
      kind: 'secretPublicPrice',
      secretTheme: 'Birds',
      reveal: null,
    });
    host.close();
    picker.close();
    other.close();
  });
});
