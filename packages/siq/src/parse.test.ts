import { describe, expect, it } from 'vitest';
import { contentSteps } from './model.ts';
import { durationSeconds, PackParseError, parsePackage } from './parse.ts';
import { everyQuestion, summarise } from './summary.ts';
import { SAMPLE_PACK_XML } from './testing/fixture.ts';

const pack = parsePackage(SAMPLE_PACK_XML);
const questions = [...everyQuestion(pack)];
const cinema = pack.rounds[0]?.themes[0];

describe('package metadata', () => {
  it('reads the header, tags and authors', () => {
    expect(pack.name).toBe('Sample pack');
    expect(pack.formatVersion).toBe(5);
    expect(pack.language).toBe('uk-UA');
    expect(pack.difficulty).toBe(5);
    expect(pack.tags).toEqual(['General knowledge']);
    expect(pack.authors).toEqual(['Sample author']);
  });

  it('reads the file manifest with its hashes', () => {
    expect(pack.files).toContainEqual({ name: 'Audio/theme.mp3', hash: 'BB22' });
    expect(pack.files).toHaveLength(4);
  });

  it('refuses a format newer than it understands', () => {
    const future = SAMPLE_PACK_XML.replace('version="5"', 'version="9"');

    expect(() => parsePackage(future)).toThrow(PackParseError);
  });

  it('refuses a file that is not a pack', () => {
    expect(() => parsePackage('<html><body>nope</body></html>')).toThrow(PackParseError);
  });

  it('never expands entities a pack declares for itself — a stranger’s entity bomb stays words', () => {
    let declarations = '<!ENTITY laugh0 "lol">';
    for (let level = 1; level < 10; level += 1) {
      declarations += `<!ENTITY laugh${level} "${`&laugh${level - 1};`.repeat(10)}">`;
    }
    const bomb = `<?xml version="1.0"?><!DOCTYPE package [${declarations}]><package name="&laugh9;" version="5"><rounds/></package>`;

    const parsed = parsePackage(bomb);

    expect(parsed.name.length).toBeLessThan(100);
  });
});

describe('rounds and themes', () => {
  it('keeps the final round apart from the normal ones', () => {
    expect(pack.rounds.map((round) => round.kind)).toEqual(['normal', 'final']);
  });

  it('keeps the theme comment, which only the host sees', () => {
    expect(cinema?.comment).toBe('Films everyone has seen.');
  });
});

describe('questions', () => {
  it('reads price, answers and the author note', () => {
    const first = cinema?.questions[0];

    expect(first?.price).toBe(100);
    expect(first?.kind).toBe('simple');
    expect(first?.right).toEqual(['Inception']);
    expect(first?.wrong).toEqual(['Tenet']);
    expect(cinema?.questions[1]?.comment).toBe('Show the still before reading.');
  });

  it('reads every special type', () => {
    expect(questions.map((question) => question.kind)).toEqual([
      'simple',
      'simple',
      'secret',
      'noRisk',
      'forAll',
      'stake',
      'stakeAll',
      'simple',
      'simple',
    ]);
  });

  it('marks background audio and the line the host reads aloud', () => {
    const [image, audio] = cinema?.questions[1]?.prompt ?? [];

    expect(image).toMatchObject({ kind: 'image', source: 'pack', value: 'i (1).jpg' });
    expect(audio).toMatchObject({ kind: 'audio', placement: 'background', waitForFinish: false });
    expect(cinema?.questions[2]?.prompt[0]).toMatchObject({ kind: 'text', placement: 'replic' });
  });

  it('keeps a complicated answer even when the answer text is empty', () => {
    const noRisk = cinema?.questions[3];

    expect(noRisk?.right).toEqual([]);
    expect(noRisk?.answerContent.map((item) => item.kind)).toEqual(['text', 'video']);
    expect(noRisk?.answerContent[1]?.value).toBe('відповідь.mp4');
  });

  it('reads a secret question as handed to someone else for a price the host names', () => {
    expect(cinema?.questions[2]?.secret).toEqual({
      selectionMode: 'exceptCurrent',
      price: { minimum: 0, maximum: 0, step: 0 },
    });
  });

  it('reads the range a stake is allowed to use', () => {
    const stake = pack.rounds[0]?.themes[1]?.questions[0];

    expect(stake?.stake).toEqual({ minimum: 100, maximum: 1000, step: 100 });
  });

  it('reads lettered answer options', () => {
    const options = pack.rounds[0]?.themes[1]?.questions[2]?.options;

    expect(options?.map((option) => option.label)).toEqual(['A', 'B', 'C']);
    expect(options?.[0]?.content[0]?.value).toBe('Cello');
  });
});

describe('summarise', () => {
  it('counts what the host is shown before creating a game', () => {
    const summary = summarise(pack);

    expect(summary.questions).toBe(9);
    expect(summary.rounds).toEqual([
      { name: '1', kind: 'normal', themes: 2, questions: 8 },
      { name: 'FINAL', kind: 'final', themes: 1, questions: 1 },
    ]);
    expect(summary.specials).toEqual({ secret: 1, noRisk: 1, forAll: 1, stake: 1, stakeAll: 1 });
    expect(summary.media).toEqual({ image: 3, audio: 1, video: 1 });
  });
});

// A pack reaching for what the sample pack does not: a logo, the format's other type names,
// the cat's two variants, and a question's own answer time.
const EXTRAS_XML = `<?xml version="1.0" encoding="utf-8"?>
<package name="Extras" version="5" logo="@logo.png" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <rounds>
    <round name="1">
      <info><comments>About the round</comments></info>
      <themes>
        <theme name="Extras">
          <questions>
            <question price="100" type="secretPublicPrice"><params><param name="question" type="content"><item>a</item></param></params><right><answer>a</answer></right></question>
            <question price="200" type="secretNoQuestion"><params><param name="question" type="content"><item>b</item></param></params><right><answer>b</answer></right></question>
            <question price="300" type="forYourself"><params><param name="question" type="content"><item>c</item></param></params><right><answer>c</answer></right></question>
            <question price="400" type="withButton"><info><comments>Everyone reads this</comments><showmanComments>Only the host</showmanComments></info><params><param name="question" type="content"><item>d</item></param><param name="answerDuration">15</param></params><right><answer>d</answer></right></question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>`;

describe('what the sample pack does not carry', () => {
  const extras = parsePackage(EXTRAS_XML);
  const extraQuestions = [...everyQuestion(extras)];

  it('reads the pack logo from its own images', () => {
    expect(extras.logo).toMatchObject({ kind: 'image', value: 'logo.png', source: 'pack' });
  });

  it("reads the cat's two variants, and the format's other names for known types", () => {
    expect(extraQuestions.map((question) => question.kind)).toEqual([
      'secretPublicPrice',
      'secretNoQuestion',
      'noRisk',
      'simple',
    ]);
  });

  it('reads a picture-point question and its tolerance', () => {
    const pointed = parsePackage(
      EXTRAS_XML.replace(
        '<param name="question" type="content"><item>a</item></param>',
        '<param name="question" type="content"><item>a</item></param><param name="answerType">point</param><param name="answerDeviation">0.05</param>',
      ),
    );
    const [first] = [...everyQuestion(pointed)];

    expect(first?.point).toEqual({ deviation: 0.05 });
    expect(extraQuestions[0]?.point).toBeUndefined();
  });

  it('reads a number question and how far off still counts', () => {
    const numbered = parsePackage(
      EXTRAS_XML.replace(
        '<param name="question" type="content"><item>a</item></param>',
        '<param name="question" type="content"><item>a</item></param><param name="answerType">number</param><param name="answerDeviation">5</param>',
      ),
    );
    const [first] = [...everyQuestion(numbered)];

    expect(first?.number).toEqual({ deviation: 5 });
    expect(first?.point).toBeUndefined();
  });

  it('plays a type it does not know as a plain question, and keeps its name', () => {
    const odd = parsePackage(EXTRAS_XML.replace('type="secretPublicPrice"', 'type="duel"'));
    const [first] = [...everyQuestion(odd)];

    expect(first).toMatchObject({ kind: 'simple', unknownType: 'duel' });
    expect(extraQuestions[0]?.unknownType).toBeUndefined();
  });

  it('sends a cat that names no hand-over rule to somebody else, as SIGame does', () => {
    expect(extraQuestions[0]?.secret?.selectionMode).toBe('exceptCurrent');
    expect(extraQuestions[1]?.secret?.selectionMode).toBe('exceptCurrent');
  });

  it("reads a question's own answer time", () => {
    expect(extraQuestions[3]?.answerSeconds).toBe(15);
    expect(extraQuestions[0]?.answerSeconds).toBeUndefined();
  });

  it("tells the table's note from the host's own", () => {
    expect(extraQuestions[3]).toMatchObject({
      comment: 'Everyone reads this',
      hostNote: 'Only the host',
    });
  });

  it('reads a theme marked to be played in order, and leaves the others alone', () => {
    const marked = parsePackage(
      EXTRAS_XML.replace('<theme name="', '<theme svoyak:order="sequential" name="'),
    );

    expect(marked.rounds[0]?.themes[0]?.sequential).toBe(true);
    expect(extras.rounds[0]?.themes[0]?.sequential).toBeUndefined();
  });

  it('reads a module cell: its module, and the content and settings the author gave it', () => {
    const cell = parsePackage(
      EXTRAS_XML.replace(
        '<question price="100" type="secretPublicPrice">',
        '<question price="100" svoyak:module="speed-round@0.1.0"><svoyak:content>{"questions":[{"text":"Q","answer":"A"}]}</svoyak:content><svoyak:settings>{"seconds":60}</svoyak:settings>',
      ).replace('</question>', '</question>'),
    );
    const [moduleCell, plain] = [...everyQuestion(cell)];

    expect(moduleCell?.module).toEqual({
      ref: 'speed-round@0.1.0',
      content: { questions: [{ text: 'Q', answer: 'A' }] },
      settings: { seconds: 60 },
    });
    expect(plain?.module).toBeUndefined();
  });

  it('reads a module cell whose JSON is broken as an empty one, never failing the pack', () => {
    const cell = parsePackage(
      EXTRAS_XML.replace(
        '<question price="100" type="secretPublicPrice">',
        '<question price="100" svoyak:module="speed-round@0.1.0"><svoyak:content>{oops</svoyak:content>',
      ),
    );

    expect([...everyQuestion(cell)][0]?.module).toEqual({
      ref: 'speed-round@0.1.0',
      content: {},
      settings: {},
    });
  });

  it('puts the theme question before a question that has only media, as the host line', () => {
    const asked = parsePackage(
      EXTRAS_XML.replace(
        '<theme name="Extras">',
        '<theme name="Extras" svoyak:question="Що звучить?">',
      ).replace(
        '<param name="question" type="content"><item>a</item></param>',
        '<param name="question" type="content"><item type="audio" isRef="True">tone.mp3</item></param>',
      ),
    );
    const [mediaOnly, withText] = [...everyQuestion(asked)];

    expect(mediaOnly?.prompt.map((item) => [item.kind, item.value, item.placement])).toEqual([
      ['text', 'Що звучить?', 'replic'],
      ['audio', 'tone.mp3', 'screen'],
    ]);
    expect(withText?.prompt.map((item) => item.value)).toEqual(['b']);
  });

  it("reads the round's own note", () => {
    expect(extras.rounds[0]?.comment).toBe('About the round');
  });
});

describe('contentSteps', () => {
  const text = (value: string, waitForFinish = true) => ({
    kind: 'text' as const,
    value,
    source: 'inline' as const,
    placement: 'screen' as const,
    waitForFinish,
  });

  it('makes each item a step of its own by default', () => {
    expect(contentSteps([text('a'), text('b')])).toEqual([[text('a')], [text('b')]]);
  });

  it('gathers items that run on into the step of the next one that waits', () => {
    expect(contentSteps([text('a', false), text('b'), text('c')])).toEqual([
      [text('a', false), text('b')],
      [text('c')],
    ]);
  });

  it('keeps trailing items that run on as a last step', () => {
    expect(contentSteps([text('a'), text('b', false)])).toEqual([[text('a')], [text('b', false)]]);
  });
});

describe('durationSeconds', () => {
  it("reads SIGame's own time span", () => {
    expect(durationSeconds('00:00:02')).toBe(2);
    expect(durationSeconds('00:01:30.5000000')).toBe(90.5);
    expect(durationSeconds('1.00:00:00')).toBe(86_400);
  });

  it('takes a bare number as seconds, and anything else as nothing', () => {
    expect(durationSeconds('7')).toBe(7);
    expect(durationSeconds('soon')).toBeNaN();
    expect(durationSeconds(undefined)).toBeNaN();
  });
});
