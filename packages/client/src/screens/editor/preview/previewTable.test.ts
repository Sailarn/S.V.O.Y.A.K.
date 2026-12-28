import type { OpenQuestion } from '@svoyak/protocol';
import { parseXml } from '@svoyak/siq/document';
import { describe, expect, it } from 'vitest';
import { PICKER, RIVAL } from '@/screens/editor/preview/previewGame';
import { previewPack } from '@/screens/editor/preview/previewPack';
import { PreviewTable } from '@/screens/editor/preview/previewTable';

const TEXT = '<param name="question" type="content"><item>What is it?</item></param>';
const ANSWER = '<right><answer>Yes</answer></right><wrong><answer>No</answer></wrong>';

function question({ type = '', params = TEXT, answers = ANSWER } = {}): string {
  const kind = type ? ` type="${type}"` : '';
  return `<question price="100"${kind}><params>${params}</params>${answers}</question>`;
}

/** A table for the first question of a round priced 100 and 300, on a clock of its own. */
function tableFor(xml: string, roundType = ''): PreviewTable {
  const document = parseXml(
    `<package name="P" version="5"><rounds><round name="R"${roundType}><themes><theme name="T"><questions>${xml}<question price="300"/></questions></theme></themes></round></rounds></package>`,
  );
  const preview = previewPack(document, [0, 0, 0], 'T');
  if (!preview) throw new Error('No question to preview.');
  let now = 1_000_000;
  return new PreviewTable(preview, () => {
    now += 1_000;
    return now;
  });
}

function openAt(table: PreviewTable, seat: number): OpenQuestion {
  const open = table.viewOf(seat, String).game?.open;
  if (!open) throw new Error('Nothing is open.');
  return open;
}

/** Plays until `reached`, or to the answer. */
function playUntil(table: PreviewTable, reached: (open: OpenQuestion) => boolean): void {
  for (let move = 0; move < 60 && table.waitingFor(); move += 1) {
    if (reached(openAt(table, PICKER))) return;
    table.next();
  }
}

function playOut(table: PreviewTable): OpenQuestion {
  playUntil(table, () => false);
  return openAt(table, PICKER);
}

function scoresOf(table: PreviewTable): number[] {
  return table.viewOf(PICKER, String).seats.map((seat) => seat.score);
}

describe('PreviewTable', () => {
  it('announces the theme and price first, and waits there for the host', () => {
    const table = tableFor(question());

    expect(openAt(table, PICKER).announcing).toBe(true);
    expect(table.waitingFor()?.afterMs).toBeNull();
  });

  it('plays a plain question through a wrong answer and a right one, both scored', () => {
    const table = tableFor(question());
    const before = scoresOf(table);

    const open = playOut(table);

    expect(open.verdicts).toEqual({
      [RIVAL]: { outcome: 'wrong', delta: -100 },
      [PICKER]: { outcome: 'right', delta: 100 },
    });
    expect(open.answers).toEqual({ [RIVAL]: 'No', [PICKER]: 'Yes' });
    expect(open.reveal?.right).toEqual(['Yes']);
    expect(scoresOf(table).map((score, index) => score - (before[index] ?? 0))).toEqual([
      100, -100, 0,
    ]);
    expect(table.waitingFor()).toBeNull();
  });

  it('gives a cat to the second player, who names its price from the pack’s range', () => {
    const table = tableFor(
      question({
        type: 'secret',
        params: `<param name="theme">Cats</param><param name="price" type="numberSet"><numberSet minimum="200" maximum="400" step="100"/></param>${TEXT}`,
      }),
    );
    playUntil(table, (open) => !open.announcing);
    expect(openAt(table, PICKER).race).toBeNull();
    expect(table.waitingFor()?.afterMs).toBeGreaterThan(0);

    const open = playOut(table);

    expect(open.secretTheme).toBe('Cats');
    expect(open.verdicts).toEqual({ [RIVAL]: { outcome: 'right', delta: 400 } });
  });

  it('takes a cat’s lowest or highest price from the whole round', () => {
    const table = tableFor(
      question({
        type: 'secret',
        params: `<param name="price" type="numberSet"><numberSet minimum="0" maximum="0" step="0"/></param>${TEXT}`,
      }),
    );

    playUntil(table, (open) => !open.announcing);

    expect(openAt(table, PICKER).secretPrice).toMatchObject({ minimum: 100, maximum: 300 });
  });

  it('plays an auction bid by bid to the second player, for the bid', () => {
    const table = tableFor(question({ type: 'stake' }));
    playUntil(table, (open) => open.stake?.highBid === 100);
    expect(openAt(table, PICKER).kindAnnounced).toBe(true);
    expect(openAt(table, PICKER).stake?.highBidder).toBe(PICKER);

    const open = playOut(table);

    expect(open.stake).toMatchObject({ highBid: 200, highBidder: RIVAL });
    expect(open.verdicts).toEqual({ [RIVAL]: { outcome: 'right', delta: 200 } });
  });

  it('gives a no-risk question to its picker alone, for double', () => {
    const open = playOut(tableFor(question({ type: 'noRisk' })));

    expect(open.verdicts).toEqual({ [PICKER]: { outcome: 'right', delta: 200 } });
  });

  it('has everybody write, one after another, hidden from each other until the answer', () => {
    const table = tableFor(question({ type: 'forAll' }));
    playUntil(table, (open) => open.answers[RIVAL] !== undefined);
    expect(openAt(table, PICKER).answers).toEqual({ [PICKER]: 'Yes', [RIVAL]: null });

    const open = playOut(table);

    expect(open.answers).toEqual({ 1: 'Yes', 2: 'No', 3: 'Yes' });
    expect(open.verdicts).toMatchObject({
      1: { delta: 100 },
      2: { delta: -100 },
      3: { delta: 100 },
    });
  });

  it('opens a final’s question with everybody’s stakes', () => {
    const table = tableFor(question(), ' type="final"');
    expect(openAt(table, PICKER).stakeAll?.pending).toEqual([1, 2, 3]);

    const open = playOut(table);

    const stakes = open.stakeAll?.stakes ?? {};
    expect(open.verdicts[RIVAL]).toEqual({ outcome: 'wrong', delta: -(stakes[RIVAL] ?? 0) });
    expect(stakes[RIVAL]).toBeGreaterThan(0);
  });

  it('gives the price at once for a cat with no question', () => {
    const open = playOut(tableFor(question({ type: 'secretNoQuestion', params: '' })));

    expect(open.verdicts).toEqual({ [RIVAL]: { outcome: 'right', delta: 100 } });
    expect(open.answers).toEqual({});
  });

  it('taps a wrong choice, then the right one', () => {
    const choices =
      '<param name="answerType">select</param><param name="answerOptions" type="group"><param name="A" type="content"><item>One</item></param><param name="B" type="content"><item>Two</item></param><param name="C" type="content"><item>Three</item></param></param>';

    const open = playOut(
      tableFor(question({ params: TEXT + choices, answers: '<right><answer>B</answer></right>' })),
    );

    expect(open.wrongLabels).toEqual(['A']);
    expect(open.verdicts[PICKER]?.outcome).toBe('right');
  });

  it('guesses a number outside the tolerance, then the number itself', () => {
    const number = '<param name="answerType">number</param><param name="answerDeviation">5</param>';

    const open = playOut(
      tableFor(question({ params: TEXT + number, answers: '<right><answer>100</answer></right>' })),
    );

    expect(open.number?.guesses).toMatchObject([
      { seat: RIVAL, right: false },
      { seat: PICKER, value: 100, right: true },
    ]);
  });

  it('taps off the right spot, then on it', () => {
    const point =
      '<param name="question" type="content"><item type="image" isRef="True">p.jpg</item></param><param name="answerType">point</param><param name="answerDeviation">0.1</param>';

    const open = playOut(
      tableFor(question({ params: point, answers: '<right><answer>0.15,0.15</answer></right>' })),
    );

    expect(open.point?.taps).toMatchObject([
      { seat: RIVAL, right: false },
      { seat: PICKER, x: 0.15, y: 0.15, right: true },
    ]);
  });

  it('keeps a step up for the pack’s own time, and moves on by itself', () => {
    const steps =
      '<param name="question" type="content"><item duration="00:00:07">One</item><item>Two</item></param>';
    const table = tableFor(question({ params: steps }));

    table.next();

    expect(openAt(table, PICKER).step).toBe(0);
    expect(table.waitingFor()?.afterMs).toBeGreaterThan(4_000);
    expect(table.waitingFor()?.afterMs).toBeLessThanOrEqual(7_000);
  });

  it('waits for a clip, and opens the buzzers when it ends', () => {
    const clip =
      '<param name="question" type="content"><item type="audio" isRef="True">a.mp3</item></param>';
    const table = tableFor(question({ params: clip }));
    table.next();
    expect(table.waitingFor()?.afterMs).toBeNull();

    table.mediaEnded();

    expect(openAt(table, PICKER).race).toMatchObject({ winnerSeat: null });
  });

  it('plays a question with nothing in it to its end', () => {
    const open = playOut(tableFor('<question price="0"/>'));

    expect(open.reveal).not.toBeNull();
  });

  it('keeps the host’s note and answer off the players’ screens', () => {
    const open = openAt(tableFor(question()), PICKER);

    expect(open.hostAnswer).toBeUndefined();
  });
});
