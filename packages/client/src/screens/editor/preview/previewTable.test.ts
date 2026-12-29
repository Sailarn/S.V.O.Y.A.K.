import type { OpenQuestion } from '@svoyak/protocol';
import { parseXml } from '@svoyak/siq/document';
import { describe, expect, it } from 'vitest';
import { PICKER, RECEIVER } from '@/screens/editor/preview/previewGame';
import { previewPack } from '@/screens/editor/preview/previewPack';
import { PreviewTable } from '@/screens/editor/preview/previewTable';

const TEXT = '<param name="question" type="content"><item>What is it?</item></param>';
const ANSWER = '<right><answer>Yes</answer></right><wrong><answer>No</answer></wrong>';

function question({ type = '', params = TEXT, answers = ANSWER } = {}): string {
  const kind = type ? ` type="${type}"` : '';
  return `<question price="100"${kind}><params>${params}</params>${answers}</question>`;
}

/** How a player does, as the number the table draws it with. */
const RIGHT = 0;
const WRONG = 0.4;
const PASS = 0.9;

/** Draws these in turn, and the last one ever after. */
function drawing(...numbers: number[]): () => number {
  let drawn = 0;
  return () => numbers[Math.min(drawn++, numbers.length - 1)] ?? 0;
}

/** The players press in the order they sit, and then do as told. */
function race(...outcomes: number[]): () => number {
  return drawing(0.1, 0.2, 0.3, ...outcomes);
}

/** A table for the first question of a round priced 100 and 300, on a clock of its own. */
function tableFor(xml: string, { roundType = '', random = drawing(RIGHT) } = {}): PreviewTable {
  const document = parseXml(
    `<package name="P" version="5"><rounds><round name="R"${roundType}><themes><theme name="T"><questions>${xml}<question price="300"/></questions></theme></themes></round></rounds></package>`,
  );
  const preview = previewPack(document, [0, 0, 0], 'T');
  if (!preview) throw new Error('No question to preview.');
  let now = 1_000_000;
  return new PreviewTable(
    preview,
    () => {
      now += 1_000;
      return now;
    },
    random,
  );
}

function openAt(table: PreviewTable, seat: number | null = null): OpenQuestion {
  const open = table.viewOf(seat, String).game?.open;
  if (!open) throw new Error('Nothing is open.');
  return open;
}

/** Presses «Next» until `reached`, or to the answer. */
function playUntil(table: PreviewTable, reached: (open: OpenQuestion) => boolean): void {
  for (let move = 0; move < 60 && table.waitingFor(); move += 1) {
    if (reached(openAt(table))) return;
    table.next();
  }
}

function playOut(table: PreviewTable): OpenQuestion {
  playUntil(table, () => false);
  return openAt(table);
}

describe('PreviewTable', () => {
  it('goes from the price to the question, its timer, and the answer, one «Next» each', () => {
    const table = tableFor(question(), { random: race(RIGHT) });
    expect(openAt(table)).toMatchObject({ announcing: true });

    table.next();
    expect(openAt(table)).toMatchObject({ announcing: false, thinkDeadline: null });
    table.next();
    expect(openAt(table).thinkDeadline).not.toBeNull();
    expect(openAt(table).race?.winnerSeat).toBeNull();
    table.next();

    expect(openAt(table).reveal?.right).toEqual(['Yes']);
    expect(table.waitingFor()).toBeNull();
  });

  it('waits for «Next» everywhere but on a running timer', () => {
    const table = tableFor(question());
    const waits: (number | null | undefined)[] = [];

    while (table.waitingFor()) {
      waits.push(table.waitingFor()?.afterMs);
      table.next();
    }

    expect(waits).toEqual([null, null, expect.any(Number)]);
    expect(waits.at(-1)).toBeGreaterThan(20_000);
  });

  it('has the players do as drawn, up to the first right one, and scores it', () => {
    const table = tableFor(question(), { random: race(WRONG, PASS, RIGHT) });
    const before = table.viewOf(null, String).seats.map((seat) => seat.score);

    const open = playOut(table);

    expect(open.verdicts).toEqual({
      1: { outcome: 'wrong', delta: -100 },
      3: { outcome: 'right', delta: 100 },
    });
    expect(open.passed).toEqual([2]);
    expect(open.answers).toEqual({ 1: 'No', 3: 'Yes' });
    const after = table.viewOf(null, String).seats.map((seat) => seat.score);
    expect(after.map((score, index) => score - (before[index] ?? 0))).toEqual([-100, 0, 100]);
  });

  it('shows the answer when nobody is right', () => {
    const passed = playOut(tableFor(question(), { random: race(PASS) }));
    const wrong = playOut(tableFor(question(), { random: race(WRONG) }));

    expect(passed.reveal).not.toBeNull();
    expect(passed.verdicts).toEqual({});
    expect(wrong.reveal).not.toBeNull();
    expect(Object.keys(wrong.verdicts)).toHaveLength(3);
  });

  it('shows a cat’s hand-over and its price, one «Next» each, then the question for it', () => {
    const table = tableFor(
      question({
        type: 'secret',
        params: `<param name="theme">Cats</param><param name="price" type="numberSet"><numberSet minimum="200" maximum="400" step="100"/></param>${TEXT}`,
      }),
    );
    table.next();
    expect(openAt(table).race).toBeNull();
    table.next();
    expect(openAt(table)).toMatchObject({
      race: { winnerSeat: RECEIVER },
      secretPrice: { minimum: 200, maximum: 400, chosen: null },
    });

    const open = playOut(table);

    expect(open.secretTheme).toBe('Cats');
    expect(open.verdicts).toEqual({ [RECEIVER]: { outcome: 'right', delta: 400 } });
  });

  it('lets the host give the cat and name its price on the stage', () => {
    const table = tableFor(
      question({
        type: 'secret',
        params: `<param name="price" type="numberSet"><numberSet minimum="200" maximum="400" step="100"/></param>${TEXT}`,
      }),
    );
    table.next();

    table.hostCommands.chooseAnswerer(3);
    table.hostCommands.choosePrice(300);

    expect(playOut(table).verdicts).toEqual({ 3: { outcome: 'right', delta: 300 } });
  });

  it('takes a cat’s lowest or highest price from the whole round', () => {
    const table = tableFor(
      question({
        type: 'secret',
        params: `<param name="price" type="numberSet"><numberSet minimum="0" maximum="0" step="0"/></param>${TEXT}`,
      }),
    );

    playUntil(table, (open) => !open.announcing);

    expect(openAt(table).secretPrice).toMatchObject({ minimum: 100, maximum: 300 });
  });

  it('shows an auction’s card and its first bid, and one bid takes it', () => {
    const table = tableFor(question({ type: 'stake' }));
    table.next();
    expect(openAt(table).kindAnnounced).toBe(true);
    table.next();
    expect(openAt(table).stake?.turn).toEqual([1, 2, 3]);
    table.next();
    expect(openAt(table).race?.winnerSeat).toBe(PICKER);

    expect(playOut(table).verdicts).toEqual({ [PICKER]: { outcome: 'right', delta: 100 } });
  });

  it('gives a no-risk question to its picker alone, for double', () => {
    const open = playOut(tableFor(question({ type: 'noRisk' })));

    expect(open.verdicts).toEqual({ [PICKER]: { outcome: 'right', delta: 200 } });
  });

  it('judges everybody at once on a question everybody answers', () => {
    const random = drawing(RIGHT, WRONG, PASS);

    const open = playOut(tableFor(question({ type: 'forAll' }), { random }));

    expect(open.answers).toEqual({ 1: 'Yes', 2: 'No' });
    expect(open.verdicts).toMatchObject({
      1: { outcome: 'right', delta: 100 },
      2: { outcome: 'wrong', delta: -100 },
      3: { outcome: 'pass', delta: 0 },
    });
  });

  it('opens a final’s question with everybody’s stakes', () => {
    const table = tableFor(question(), { roundType: ' type="final"' });
    expect(openAt(table).stakeAll?.pending).toEqual([1, 2, 3]);
    table.next();
    expect(openAt(table).stakeAll?.pending).toEqual([]);

    const open = playOut(table);

    const stake = open.stakeAll?.stakes[PICKER] ?? 0;
    expect(stake).toBeGreaterThan(0);
    expect(open.verdicts[PICKER]).toEqual({ outcome: 'right', delta: stake });
  });

  it('gives the price at once for a cat with no question', () => {
    const open = playOut(tableFor(question({ type: 'secretNoQuestion', params: '' })));

    expect(open.verdicts).toEqual({ [RECEIVER]: { outcome: 'right', delta: 100 } });
    expect(open.answers).toEqual({});
  });

  it('taps a different wrong choice each time', () => {
    const choice = (label: string) =>
      `<param name="${label}" type="content"><item>${label}</item></param>`;
    const choices = `<param name="answerType">select</param><param name="answerOptions" type="group">${['A', 'B', 'C', 'D'].map(choice).join('')}</param>`;

    const open = playOut(
      tableFor(question({ params: TEXT + choices, answers: '<right><answer>B</answer></right>' }), {
        random: race(WRONG, WRONG, RIGHT),
      }),
    );

    expect(open.wrongLabels).toEqual(['A', 'C']);
    expect(open.verdicts[3]?.outcome).toBe('right');
  });

  it('guesses a number outside the tolerance, then the number itself', () => {
    const number = '<param name="answerType">number</param><param name="answerDeviation">5</param>';

    const open = playOut(
      tableFor(
        question({ params: TEXT + number, answers: '<right><answer>100</answer></right>' }),
        { random: race(WRONG, RIGHT) },
      ),
    );

    expect(open.number?.guesses).toMatchObject([
      { seat: 1, right: false },
      { seat: 2, value: 100, right: true },
    ]);
  });

  it('taps off the right spot, then on it', () => {
    const point =
      '<param name="question" type="content"><item type="image" isRef="True">p.jpg</item></param><param name="answerType">point</param><param name="answerDeviation">0.1</param>';

    const open = playOut(
      tableFor(question({ params: point, answers: '<right><answer>0.15,0.15</answer></right>' }), {
        random: race(WRONG, RIGHT),
      }),
    );

    expect(open.point?.taps).toMatchObject([
      { seat: 1, right: false },
      { seat: 2, x: 0.15, y: 0.15, right: true },
    ]);
  });

  it('keeps a step up for the pack’s own time, and moves on by itself', () => {
    const steps =
      '<param name="question" type="content"><item duration="00:00:07">One</item><item>Two</item></param>';
    const table = tableFor(question({ params: steps }));

    table.next();

    expect(openAt(table).step).toBe(0);
    expect(table.waitingFor()?.afterMs).toBeGreaterThan(4_000);
    expect(table.waitingFor()?.afterMs).toBeLessThanOrEqual(7_000);
  });

  it('waits for a clip the host may pause, and starts the timer when it ends', () => {
    const clip =
      '<param name="question" type="content"><item type="audio" isRef="True">a.mp3</item></param>';
    const table = tableFor(question({ params: clip }));
    table.next();
    expect(table.waitingFor()?.afterMs).toBeNull();

    table.hostCommands.controlMedia('question', 'pause', 4);
    expect(openAt(table).playback).toMatchObject({ playing: false, at: 4 });
    table.mediaEnded();

    expect(openAt(table).race).toMatchObject({ winnerSeat: null });
  });

  it('plays a question with nothing in it to its end', () => {
    const open = playOut(tableFor('<question price="0"/>'));

    expect(open.reveal).not.toBeNull();
  });

  it('shows the answer beforehand to the host alone', () => {
    const table = tableFor(question());

    expect(openAt(table, null).hostAnswer?.right).toEqual(['Yes']);
    expect(openAt(table, PICKER).hostAnswer).toBeUndefined();
  });
});
