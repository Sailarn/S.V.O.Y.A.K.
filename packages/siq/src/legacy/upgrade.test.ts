import { describe, expect, it } from 'vitest';
import type { Question } from '../model.ts';
import { parsePackage } from '../parse.ts';
import { everyQuestion } from '../summary.ts';

/** A version-4 pack around one theme of questions, written the old way. */
function oldPack(questions: string): Question[] {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<package name="Old" version="4" xmlns="http://vladimirkhil.com/ygpackage3.0.xsd">
  <rounds><round name="1"><themes><theme name="T"><questions>${questions}</questions></theme></themes></round></rounds>
</package>`;
  return [...everyQuestion(parsePackage(xml))];
}

const one = (question: string): Question => {
  const [read] = oldPack(question);
  if (!read) throw new Error('no question read');
  return read;
};

describe('an old pack’s content', () => {
  it('turns each atom into today’s item, in order', () => {
    const question = one(`<question price="100"><scenario>
      <atom>Plain text</atom>
      <atom type="say">The host's line</atom>
      <atom type="image">@boat.png</atom>
      <atom type="voice">@tune.mp3</atom>
      <atom type="video">https://example.com/clip.mp4</atom>
    </scenario><right><answer>A</answer></right></question>`);

    expect(question.prompt).toEqual([
      {
        kind: 'text',
        value: 'Plain text',
        source: 'inline',
        placement: 'screen',
        waitForFinish: true,
      },
      {
        kind: 'text',
        value: "The host's line",
        source: 'inline',
        placement: 'replic',
        waitForFinish: true,
      },
      {
        kind: 'image',
        value: 'boat.png',
        source: 'pack',
        placement: 'screen',
        waitForFinish: true,
      },
      {
        kind: 'audio',
        value: 'tune.mp3',
        source: 'pack',
        placement: 'background',
        waitForFinish: true,
      },
      {
        kind: 'video',
        value: 'https://example.com/clip.mp4',
        source: 'url',
        placement: 'screen',
        waitForFinish: true,
      },
    ]);
  });

  it('reads a time as a duration, and -1 as "go straight on"', () => {
    const question = one(`<question price="100"><scenario>
      <atom time="8">Eight seconds</atom><atom time="-1">No wait</atom><atom>Last</atom>
    </scenario><right><answer>A</answer></right></question>`);

    expect(question.prompt.map((item) => [item.seconds, item.waitForFinish])).toEqual([
      [8, true],
      [undefined, false],
      [undefined, true],
    ]);
  });

  it('puts everything after a marker into the answer’s content', () => {
    const question = one(`<question price="100"><scenario>
      <atom>Question</atom><atom type="marker" /><atom type="image">@answer.png</atom>
    </scenario><right><answer>A</answer></right></question>`);

    expect(question.prompt.map((item) => item.value)).toEqual(['Question']);
    expect(question.answerContent.map((item) => item.value)).toEqual(['answer.png']);
  });

  it('keeps the comment and the right and wrong answers as they are', () => {
    const question = one(`<question price="100"><info><comments>Note</comments></info>
      <scenario><atom>Q</atom></scenario>
      <right><answer>Kyiv</answer></right><wrong><answer>Lviv</answer></wrong></question>`);

    expect(question).toMatchObject({ comment: 'Note', right: ['Kyiv'], wrong: ['Lviv'] });
  });
});

describe('an old pack’s question types', () => {
  const typed = (type: string) =>
    one(`<question price="100">${type}<scenario><atom>Q</atom></scenario>
      <right><answer>A</answer></right></question>`);

  it('reads an auction as a stake question and sponsored as no-risk', () => {
    expect(typed('<type name="auction" />').kind).toBe('stake');
    expect(typed('<type name="sponsored" />').kind).toBe('noRisk');
    expect(typed('<type name="simple" />').kind).toBe('simple');
  });

  it('reads a plain cat: told after, never kept by its picker, at a fixed price', () => {
    const question = typed(
      '<type name="cat"><param name="theme">Birds</param><param name="cost">500</param></type>',
    );

    expect(question.kind).toBe('secret');
    expect(question.secret).toEqual({
      selectionMode: 'exceptCurrent',
      theme: 'Birds',
      price: { minimum: 500, maximum: 500, step: 0 },
    });
  });

  it('reads a bagcat’s price range, whether it may be kept, and when it is told', () => {
    const before = typed(`<type name="bagcat"><param name="theme">T</param>
      <param name="cost">[100;1000]/200</param><param name="self">true</param>
      <param name="knows">before</param></type>`);
    const noStep = typed(`<type name="bagcat"><param name="cost">[100;500]</param></type>`);

    expect(before.kind).toBe('secretPublicPrice');
    expect(before.secret).toMatchObject({
      selectionMode: 'any',
      price: { minimum: 100, maximum: 1000, step: 200 },
    });
    expect(noStep.secret?.price).toEqual({ minimum: 100, maximum: 500, step: 400 });
  });

  it('reads a bagcat that is never told as a cat with no question, its content dropped', () => {
    const question = typed(
      '<type name="bagcat"><param name="cost">700</param><param name="knows">never</param></type>',
    );

    expect(question.kind).toBe('secretNoQuestion');
    expect(question.prompt).toEqual([]);
  });

  it('reads a question with no price as an empty plain one', () => {
    const [question] = oldPack(`<question price="-1"><type name="auction" />
      <scenario><atom>Q</atom></scenario><right><answer>A</answer></right></question>`);

    expect(question).toMatchObject({ kind: 'simple', prompt: [] });
  });
});

describe('a pack already in today’s shape', () => {
  it('passes through untouched, whatever its version says', () => {
    const [question] = oldPack(`<question price="100"><params><param name="question" type="content">
      <item>Already new</item></param></params><right><answer>A</answer></right></question>`);

    expect(question?.prompt.map((item) => item.value)).toEqual(['Already new']);
  });
});
