import { beforeAll, describe, expect, it } from 'vitest';
import { importXmlPack, playingRoom, showPicked, useLiveServer } from './harness.ts';

useLiveServer();

// One question of two steps: a slide, then the question about it.
const STEPPED_XML = `<?xml version="1.0" encoding="utf-8"?>
<package name="Steps" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <rounds>
    <round name="1">
      <themes>
        <theme name="Авто">
          <questions>
            <question price="100"><params><param name="question" type="content"><item>Продаю Audi 80 B4 1995</item><item>Якого року машина?</item></param></params><right><answer>1995</answer></right></question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>`;

let steppedPackId: string;
beforeAll(async () => {
  steppedPackId = await importXmlPack(STEPPED_XML, {});
});

/** The stepped question up, on its last step. */
async function steppedQuestion() {
  const players = await playingRoom({ packId: steppedPackId });
  players.picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
  await showPicked(players.host, { themeIndex: 0, questionIndex: 0 });
  await players.picker.next('room', (message) => message.room.game?.open?.step === 1);
  return players;
}

describe("going back to a question's earlier steps", () => {
  it('opens for everyone once the host allows it on a later step', async () => {
    const { host, picker, other } = await steppedQuestion();

    host.socket.send(JSON.stringify({ t: 'open_look_back' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.lookBack === true);

    expect(view.room.game?.open?.step).toBe(1);
    host.close();
    picker.close();
    other.close();
  });

  it('stays shut when a player asks', async () => {
    const { host, picker, other } = await steppedQuestion();

    picker.socket.send(JSON.stringify({ t: 'open_look_back' }));
    picker.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const view = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(view.room.game?.open?.lookBack).toBeUndefined();
    host.close();
    picker.close();
    other.close();
  });
});
