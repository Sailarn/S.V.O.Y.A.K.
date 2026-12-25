import { beforeAll, describe, expect, it } from 'vitest';
import { importXmlPack, playingRoom, showPicked, useLiveServer } from './harness.ts';

useLiveServer();

// One round, one theme: a module cell first, then an ordinary question.
const MODULE_XML = `<?xml version="1.0" encoding="utf-8"?>
<package name="Modules" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd" xmlns:svoyak="https://github.com/Sailarn/S.V.O.Y.A.K.">
  <rounds>
    <round name="1">
      <themes>
        <theme name="Modules">
          <questions>
            <question price="100" svoyak:module="speed-round@0.1.0"><svoyak:content>{"questions":[{"text":"Q","answer":"A"}]}</svoyak:content><svoyak:settings>{"seconds":60}</svoyak:settings></question>
            <question price="200"><params><param name="question" type="content"><item>Q2</item></param></params><right><answer>A2</answer></right></question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>`;

/** The module's manifest, in the pack beside the cell: a seat may win at most the price. */
const MANIFEST = JSON.stringify({
  id: 'speed-round',
  version: '0.1.0',
  api: 1,
  name: { uk: 'Самий Умний', ru: 'Самый Умный', en: 'The Smartest' },
  players: { min: 1 },
  content: { type: 'object' },
  settings: { type: 'object' },
  limits: { maxScore: 1 },
});

// The same module in a cat: handed over before it plays (D-193).
const CAT_MODULE_XML = MODULE_XML.replace(
  '<question price="100" svoyak:module',
  '<question price="100" type="secretPublicPrice" svoyak:module',
);

let modulePackId: string;
let catModulePackId: string;
beforeAll(async () => {
  modulePackId = await importXmlPack(MODULE_XML, {
    'modules/speed-round@0.1.0/module.json': MANIFEST,
  });
  catModulePackId = await importXmlPack(CAT_MODULE_XML, {
    'modules/speed-round@0.1.0/module.json': MANIFEST,
  });
});

/** A table with the module cell picked and up: the host's copy about to start the brain. */
async function moduleTable() {
  const players = await playingRoom({ packId: modulePackId });
  players.picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
  await showPicked(players.host, { themeIndex: 0, questionIndex: 0 });
  const out = (message: unknown) =>
    players.host.socket.send(JSON.stringify({ t: 'module_out', message }));
  return { ...players, out };
}

describe('a module cell in a live room', () => {
  it("gives the brain's content and saved state to the host alone, and each screen its own view", async () => {
    const { host, picker, other, out } = await moduleTable();

    out({ t: 'save', state: { index: 0 } });
    out({ t: 'show', views: { all: { shared: true }, seats: { '1': { mine: true } } } });
    out({ t: 'controls', controls: { answering: 1, hostAnswer: 'A', host: ['verdict'] } });

    const hostView = await host.next(
      'room',
      (message) => message.room.game?.open?.module?.controls.answering === 1,
    );
    const pickerView = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.controls.answering === 1,
    );
    const otherView = await other.next(
      'room',
      (message) => message.room.game?.open?.module?.controls.answering === 1,
    );
    expect(hostView.room.game?.open?.module).toMatchObject({
      content: { questions: [{ answer: 'A' }] },
      saved: { index: 0 },
      controls: { hostAnswer: 'A' },
    });
    expect(pickerView.room.game?.open?.module).toMatchObject({ view: { mine: true } });
    expect(pickerView.room.game?.open?.module).not.toHaveProperty('content');
    expect(pickerView.room.game?.open?.module?.controls.hostAnswer).toBeNull();
    expect(otherView.room.game?.open?.module).toMatchObject({ view: { shared: true } });
  });

  it("carries a control's use to the brain only when it is on for whoever used it", async () => {
    const { host, picker, other, out } = await moduleTable();
    out({ t: 'controls', controls: { answering: 1, seats: { '1': ['answer'] } } });
    await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.controls.answering === 1,
    );

    other.socket.send(JSON.stringify({ t: 'module_use', control: 'answer', value: 'forged' }));
    picker.socket.send(JSON.stringify({ t: 'module_use', control: 'answer', value: 'Лісабон' }));

    const heard = await host.next('module_in');
    expect(heard.message).toEqual({
      t: 'control',
      from: { role: 'player', seat: 1 },
      control: 'answer',
      value: 'Лісабон',
    });
  });

  it("carries a player's pass on the whole question to the brain when their seat has it", async () => {
    const { host, picker, out } = await moduleTable();
    out({ t: 'controls', controls: { seats: { '1': ['pass', 'passAll'] } } });
    await picker.next('room', (message) =>
      Boolean(message.room.game?.open?.module?.controls.seats['1']?.includes('passAll')),
    );

    picker.socket.send(JSON.stringify({ t: 'module_use', control: 'passAll' }));

    const heard = await host.next('module_in');
    expect(heard.message).toEqual({
      t: 'control',
      from: { role: 'player', seat: 1 },
      control: 'passAll',
    });
  });

  it('tells every screen who passed the whole question, until the module races that seat again', async () => {
    const { picker, out } = await moduleTable();
    out({ t: 'controls', controls: { seats: { '1': ['passAll'] } } });
    await picker.next('room', (message) =>
      Boolean(message.room.game?.open?.module?.controls.seats['1']?.includes('passAll')),
    );

    picker.socket.send(JSON.stringify({ t: 'module_use', control: 'passAll' }));
    const passed = await picker.next('room', (message) =>
      Boolean(message.room.game?.open?.module?.passedAll?.length),
    );
    expect(passed.room.game?.open?.module?.passedAll).toEqual([1]);

    out({ t: 'race', action: 'open', seats: [1] });
    const racing = await picker.next('room', (message) =>
      Boolean(message.room.game?.open?.module?.race),
    );
    expect(racing.room.game?.open?.module?.passedAll).toEqual([]);
  });

  it("carries the host's multiplier on a verdict to the brain when the module offers it", async () => {
    const { host, picker, out } = await moduleTable();
    out({ t: 'controls', controls: { answering: 1, host: ['verdict', 'multiplier'] } });
    await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.controls.answering === 1,
    );

    host.socket.send(JSON.stringify({ t: 'module_use', control: 'right', multiplier: 0.5 }));

    const heard = await host.next('module_in');
    expect(heard.message).toEqual({
      t: 'control',
      from: { role: 'host', seat: null },
      control: 'right',
      multiplier: 0.5,
    });
  });

  it("tells the room the host's verdict on an answer inside the module, the points left to it", async () => {
    const { host, picker, out } = await moduleTable();
    out({ t: 'controls', controls: { answering: 1, host: ['verdict'] } });
    await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.controls.answering === 1,
    );

    host.socket.send(JSON.stringify({ t: 'module_use', control: 'wrong' }));

    const told = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'moduleJudged'),
    );
    expect(told.room.feed.find((entry) => entry.event === 'moduleJudged')?.detail).toEqual({
      kind: 'moduleJudged',
      subject: expect.any(String),
      outcome: 'wrong',
    });
    expect(told.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
  });

  it('marks the verdict quiet when the module sounds its own, and sends its cue to the screens it is for', async () => {
    const { host, picker, other, out } = await moduleTable();
    out({ t: 'controls', controls: { answering: 1, host: ['verdict'], verdictSound: false } });
    await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.controls.answering === 1,
    );

    // The cue first: a screen that sees the verdict after it has seen the cue, if it was sent.
    out({ t: 'cue', name: 'right', for: 1 });
    host.socket.send(JSON.stringify({ t: 'module_use', control: 'right' }));

    const told = await picker.next('room', (message) =>
      Boolean(
        message.room.game?.open?.module?.cue &&
          message.room.feed.some((entry) => entry.event === 'moduleJudged'),
      ),
    );
    const unheard = await other.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'moduleJudged'),
    );
    expect(told.room.feed.find((entry) => entry.event === 'moduleJudged')?.detail).toMatchObject({
      outcome: 'right',
      quiet: true,
    });
    expect(told.room.game?.open?.module?.cue).toMatchObject({ asset: 'right', for: 1 });
    expect(unheard.room.game?.open?.module).not.toHaveProperty('cue');
  });

  it("runs the game's buzzer: the first press of a seat it is open for wins, and the brain is told", async () => {
    const { host, picker, other, out } = await moduleTable();
    out({ t: 'race', action: 'open', seats: [2] });
    await other.next(
      'room',
      (message) => message.room.game?.open?.module?.race?.includes(2) === true,
    );

    picker.socket.send(JSON.stringify({ t: 'module_press' }));
    other.socket.send(JSON.stringify({ t: 'module_press' }));

    expect((await host.next('module_in')).message).toEqual({ t: 'race', open: false, winner: 2 });
  });

  it('stops its timers for a game pause and tells the brain, then runs them on', async () => {
    const { host, picker, out } = await moduleTable();
    out({ t: 'timer', action: 'start', name: 'set', ms: 60_000 });
    await picker.next('room', (message) => message.room.game?.open?.module?.timers.set != null);

    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    const paused = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.timers.set?.runningSince === null,
    );
    expect((await host.next('module_in')).message).toEqual({ t: 'pause', paused: true });
    host.socket.send(JSON.stringify({ t: 'pause', paused: false }));

    expect(paused.room.game?.open?.module?.timers.set?.remainingMs).toBeGreaterThan(55_000);
    expect((await host.next('module_in')).message).toEqual({ t: 'pause', paused: false });
    await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.timers.set?.runningSince != null,
    );
  });

  it('tells the brain a timer ran out, and keeps it at 0 for a brain that was away then', async () => {
    const { host, picker, out } = await moduleTable();

    out({ t: 'timer', action: 'start', name: 'set', ms: 20 });
    const told = await host.next('module_in', (message) => message.message.t === 'timeUp');
    const kept = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.timers.set?.remainingMs === 0,
    );

    expect(told.message).toEqual({ t: 'timeUp', name: 'set' });
    expect(kept.room.game?.open?.module?.timers.set).toEqual({
      remainingMs: 0,
      runningSince: null,
    });
  });

  it('plays its media for the screens it is for, stands it still for a pause, and stops it at the end', async () => {
    const { host, picker, other, out } = await moduleTable();

    out({ t: 'media', action: 'play', file: 'set.mp3', loop: true, for: 1 });
    const heard = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.media != null,
    );
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    const paused = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.media?.pausedAt != null,
    );
    // Seen once the pause is, so after the media began.
    const unheard = await other.next('room', (message) => message.room.game?.pausedSince != null);
    host.socket.send(JSON.stringify({ t: 'pause', paused: false }));
    await picker.next('room', (message) => message.room.game?.pausedSince === null);
    out({ t: 'finish', scores: [], summary: '' });
    const finished = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.proposal != null,
    );

    expect(heard.room.game?.open?.module?.media).toMatchObject({
      source: { file: 'set.mp3' },
      loop: true,
      for: 1,
    });
    expect(unheard.room.game?.open?.module).not.toHaveProperty('media');
    expect(paused.room.game?.open?.module?.media?.pausedAt).toBeGreaterThan(0);
    expect(finished.room.game?.open?.module).not.toHaveProperty('media');
  });

  it('stands still whole for a game pause: no press, tap, verdict, timer or result moves it, its state and views still kept', async () => {
    const { host, picker, out } = await moduleTable();
    out({ t: 'race', action: 'open', seats: [1] });
    await picker.next('room', (message) => message.room.game?.open?.module?.race != null);
    host.socket.send(JSON.stringify({ t: 'pause', paused: true }));
    await host.next('module_in', (message) => message.message.t === 'pause');

    picker.socket.send(JSON.stringify({ t: 'module_press' }));
    picker.socket.send(JSON.stringify({ t: 'module_input', data: { tap: 1 } }));
    host.socket.send(JSON.stringify({ t: 'module_use', control: 'wrong' }));
    out({ t: 'timer', action: 'start', name: 'set', ms: 60_000 });
    out({ t: 'finish', scores: [], summary: '' });
    out({ t: 'save', state: { paused: true } });
    out({ t: 'show', views: { all: { pauseScreen: true } } });

    const shown = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.view != null,
    );
    const module = shown.room.game?.open?.module;
    expect(module?.view).toEqual({ pauseScreen: true });
    expect(module?.race).toEqual([1]);
    expect(module?.timers).toEqual({});
    expect(module?.proposal ?? null).toBeNull();
    expect(shown.room.feed.some((entry) => entry.event === 'moduleJudged')).toBe(false);
    host.socket.send(JSON.stringify({ t: 'pause', paused: false }));
    picker.socket.send(JSON.stringify({ t: 'module_press' }));
    expect(
      (await host.next('module_in', (message) => message.message.t === 'race')).message,
    ).toEqual({
      t: 'race',
      open: false,
      winner: 1,
    });
  });

  it("proposes nothing of a result beyond its module's own limit: the host scores by hand", async () => {
    const { picker, out } = await moduleTable();

    out({ t: 'finish', scores: [{ seat: 1, delta: 200 }], summary: 'Оксана: 2 / 1' });

    const proposed = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.proposal != null,
    );
    expect(proposed.room.game?.open?.module?.proposal).toEqual({
      scores: [],
      summary: 'Оксана: 2 / 1',
    });
  });

  it("turns the brain's result into a proposal, and moves the scores only once the host accepts", async () => {
    const { host, picker, out } = await moduleTable();

    out({
      t: 'finish',
      scores: [{ seat: 1, delta: 100, note: '1 / 1' }],
      summary: 'Оксана: 1 / 1',
    });
    await picker.next('room', (message) => message.room.game?.open?.module?.proposal != null);
    host.socket.send(JSON.stringify({ t: 'module_settle', accept: true }));

    const settled = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(settled.room.seats.find((seat) => seat.seat === 1)?.score).toBe(100);
  });

  it("gives each score its own note as the feed's reason, and the next pick to the one who won", async () => {
    const { host, picker, out } = await moduleTable();

    out({
      t: 'finish',
      scores: [
        { seat: 1, delta: -100, note: 'Не та пісня' },
        { seat: 2, delta: 100, note: 'Вгадано за 2 с' },
      ],
      summary: 'Вгадано: Joji — Glimpse of Us',
    });
    await picker.next('room', (message) => message.room.game?.open?.module?.proposal != null);
    host.socket.send(JSON.stringify({ t: 'module_settle', accept: true }));

    const settled = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    const lines = settled.room.feed.flatMap((entry) =>
      entry.detail?.kind === 'moduleScore' ? [entry.detail] : [],
    );
    expect(lines.map((line) => [line.seat, line.delta, line.reason])).toEqual([
      [1, -100, 'Не та пісня'],
      [2, 100, 'Вгадано за 2 с'],
    ]);
    expect(settled.room.feed.some((entry) => entry.event === 'unscored')).toBe(false);
    expect(settled.room.game?.pickerSeat).toBe(2);
  });

  it('lets the host change a seat’s module points from its line: only that score moves, by the difference', async () => {
    const { host, picker, out } = await moduleTable();
    out({ t: 'finish', scores: [{ seat: 2, delta: 100 }], summary: 'Вгадано' });
    await picker.next('room', (message) => message.room.game?.open?.module?.proposal != null);
    host.socket.send(JSON.stringify({ t: 'module_settle', accept: true }));
    const settled = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    const line = settled.room.feed.find((entry) => entry.detail?.kind === 'moduleScore');

    host.socket.send(
      JSON.stringify({ t: 'change_score', entryId: line?.id ?? '', outcome: null, delta: 50 }),
    );
    const changed = await picker.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'verdictChanged'),
    );

    expect(changed.room.seats.find((seat) => seat.seat === 2)?.score).toBe(50);
    const after = changed.room.feed.find((entry) => entry.id === line?.id)?.detail;
    expect(after?.kind === 'moduleScore' && [after.delta, after.changed]).toEqual([50, true]);
  });

  it("plays a cat's steps first: handed over, no answer clock, and the result scored as any", async () => {
    const players = await playingRoom({ packId: catModulePackId });
    const { host, picker, other } = players;
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
    await showPicked(host, { themeIndex: 0, questionIndex: 0 });

    picker.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const handed = await other.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat === 2,
    );
    host.socket.send(
      JSON.stringify({
        t: 'module_out',
        message: { t: 'finish', scores: [{ seat: 2, delta: 100 }], summary: 'Тарас: 1 / 1' },
      }),
    );
    await picker.next('room', (message) => message.room.game?.open?.module?.proposal != null);
    host.socket.send(JSON.stringify({ t: 'module_settle', accept: true }));
    const settled = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(handed.room.game?.open?.kind).toBe('secretPublicPrice');
    expect(handed.room.game?.open?.answerDeadline).toBeNull();
    expect(settled.room.seats.find((seat) => seat.seat === 2)?.score).toBe(100);
  });

  it('leaves the pick where it was when nobody won anything', async () => {
    const { host, picker, out } = await moduleTable();

    out({ t: 'finish', scores: [{ seat: 2, delta: -100 }], summary: 'Ніхто не вгадав' });
    await picker.next('room', (message) => message.room.game?.open?.module?.proposal != null);
    host.socket.send(JSON.stringify({ t: 'module_settle', accept: true }));

    const settled = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(settled.room.game?.pickerSeat).toBe(1);
  });
});

describe('a module cell looked at once it is over', () => {
  it('is what the module says was played, for whoever asks and nobody else', async () => {
    const { host, picker, other, out } = await moduleTable();
    const recap = [{ text: 'Q', answer: 'A' }];
    out({ t: 'finish', scores: [{ seat: 1, delta: 100 }], summary: '1 / 1', recap });
    const proposed = await picker.next(
      'room',
      (message) => message.room.game?.open?.module?.proposal != null,
    );
    const heading = proposed.room.feed.find(({ detail }) => detail?.kind === 'question')?.id ?? '';
    const ask = () => other.socket.send(JSON.stringify({ t: 'open_finished', heading }));

    ask();
    const early = await other.next('finished_opened');
    host.socket.send(JSON.stringify({ t: 'module_settle', accept: true }));
    await other.next('room', (message) => message.room.game?.open?.reveal != null);
    ask();
    const over = await other.next('finished_opened');

    expect(JSON.stringify(proposed.room.game)).not.toContain('recap');
    expect(early.question).toBeNull();
    expect(over.question).toMatchObject({ recap });
  });
});
