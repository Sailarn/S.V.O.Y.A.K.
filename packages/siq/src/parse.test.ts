import { describe, expect, it } from 'vitest';
import { everyQuestion, summarise } from './model.ts';
import { PackParseError, parsePackage } from './parse.ts';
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
