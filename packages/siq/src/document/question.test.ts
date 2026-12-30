import { describe, expect, it } from 'vitest';
import { newQuestion } from './factories.ts';
import { withHostComment } from './info.ts';
import { questionModel } from './preview.ts';
import {
  optionLabels,
  questionSettings,
  withAnswerSeconds,
  withAnswers,
  withAnswerType,
  withNumberAnswer,
  withOptionCount,
  withPointAnswer,
  withPriceRange,
  withQuestionType,
  withSecretTheme,
  withSelectionMode,
} from './question.ts';
import { parseXml, rootOf, serializeXml, type XmlElement } from './xmlTree.ts';

function childNames(element: XmlElement): string[] {
  return element.children.flatMap((child) => (child.kind === 'element' ? [child.name] : []));
}

describe('questionSettings', () => {
  it('reads an empty question as a simple one answered in words', () => {
    expect(questionSettings(newQuestion(100))).toEqual({
      type: '',
      selectionMode: null,
      theme: '',
      price: null,
      answerType: '',
      deviation: null,
      answerSeconds: null,
      right: [''],
      wrong: [],
      hostComment: '',
    });
  });

  it('reads a cat’s settings', () => {
    const cat = rootOf(
      parseXml(
        '<question price="300" type="secret"><params><param name="question" type="content"><item>Q</item></param><param name="selectionMode">any</param><param name="theme">Cats</param><param name="price" type="numberSet"><numberSet minimum="100" maximum="500" step="100" /></param></params><right><answer>A</answer></right></question>',
      ),
    );

    expect(questionSettings(cat)).toMatchObject({
      type: 'secret',
      selectionMode: 'any',
      theme: 'Cats',
      price: { minimum: 100, maximum: 500, step: 100 },
    });
  });
});

describe('the type', () => {
  it('makes a cat that the game plays as a cat, kept from its picker', () => {
    const cat = withQuestionType(newQuestion(100), 'secret');

    expect(questionModel(cat).kind).toBe('secret');
    expect(questionModel(cat).secret?.selectionMode).toBe('exceptCurrent');
  });

  it('drops a cat’s settings when it becomes a plain question', () => {
    const cat = withSecretTheme(
      withPriceRange(withQuestionType(newQuestion(100), 'secret'), {
        minimum: 100,
        maximum: 100,
        step: 0,
      }),
      'Cats',
    );

    const simple = withQuestionType(cat, 'simple');

    expect(serializeXml({ nodes: [simple] })).not.toMatch(
      /selectionMode|name="theme"|numberSet|<question[^>]* type=/,
    );
    expect(questionModel(simple).kind).toBe('simple');
  });

  it('keeps a stake’s price range, which only a stake and a cat use', () => {
    const stake = withPriceRange(withQuestionType(newQuestion(100), 'stake'), {
      minimum: 100,
      maximum: 1000,
      step: 100,
    });

    expect(questionModel(stake).stake).toEqual({ minimum: 100, maximum: 1000, step: 100 });
    expect(questionModel(withQuestionType(stake, 'noRisk')).stake).toBeUndefined();
  });

  it('sets a cat’s theme and who may receive it', () => {
    const cat = withSelectionMode(
      withSecretTheme(withQuestionType(newQuestion(100), 'secret'), 'Birds'),
      'any',
    );

    expect(questionModel(cat).secret).toMatchObject({ theme: 'Birds', selectionMode: 'any' });
  });
});

describe('answering', () => {
  it('turns a question into A–D options, the game reading every letter', () => {
    const lettered = withAnswerType(newQuestion(100), 'select');

    expect(optionLabels(lettered)).toEqual(['A', 'B', 'C', 'D']);
    expect(questionModel(lettered).options?.map((option) => option.label)).toEqual([
      'A',
      'B',
      'C',
      'D',
    ]);
  });

  it('adds and removes letters', () => {
    const lettered = withAnswerType(newQuestion(100), 'select');

    expect(optionLabels(withOptionCount(lettered, 6))).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(optionLabels(withOptionCount(lettered, 2))).toEqual(['A', 'B']);
  });

  it('makes a point question with its spot and tolerance', () => {
    const point = withPointAnswer(withAnswerType(newQuestion(100), 'point'), 0.25, 0.75, 0.05);

    expect(questionModel(point).point).toEqual({ deviation: 0.05 });
    expect(questionModel(point).right).toEqual(['0.25,0.75']);
  });

  it('moves a spot and keeps the picture ratio the pack names', () => {
    const pack = withAnswers(withAnswerType(newQuestion(100), 'point'), ['0.1,0.2,1.98'], []);

    const moved = withPointAnswer(pack, 0.25, 0.75, 0.05);

    expect(questionModel(moved).right).toEqual(['0.25,0.75,1.98']);
  });

  it('takes no ratio from an answer in words with commas', () => {
    const words = withAnswers(withAnswerType(newQuestion(100), 'point'), ['Paris, London, 3'], []);

    const point = withPointAnswer(words, 0.25, 0.75, 0.05);

    expect(questionModel(point).right).toEqual(['0.25,0.75']);
  });

  it('makes a number question with its right number and how far off counts', () => {
    const numbered = withNumberAnswer(withAnswerType(newQuestion(100), 'number'), 1914, 2);

    expect(questionModel(numbered).number).toEqual({ deviation: 2 });
    expect(questionModel(numbered).right).toEqual(['1914']);
  });

  it('goes back to words, dropping options and the tolerance', () => {
    const point = withAnswerType(withAnswerType(newQuestion(100), 'select'), 'point');

    const words = withAnswerType(point, 'text');

    expect(serializeXml({ nodes: [words] })).not.toMatch(
      /answerType|answerOptions|answerDeviation/,
    );
  });
});

describe('answers, the host’s comment and the time', () => {
  it('writes right and wrong answers the game reads', () => {
    const question = withAnswers(newQuestion(100), ['Kyiv', 'Київ'], ['Lviv']);

    expect([questionModel(question).right, questionModel(question).wrong]).toEqual([
      ['Kyiv', 'Київ'],
      ['Lviv'],
    ]);
  });

  it('keeps one empty right answer when there are none, as SIQuester does', () => {
    const question = withAnswers(newQuestion(100), [], []);

    expect(serializeXml({ nodes: [question] })).toContain('<right><answer /></right>');
    expect(childNames(question)).not.toContain('wrong');
  });

  it('writes the host’s comment the game shows the host', () => {
    expect(questionModel(withHostComment(newQuestion(100), 'Read slowly')).hostNote).toBe(
      'Read slowly',
    );
  });

  it('writes and clears the time to answer', () => {
    const timed = withAnswerSeconds(newQuestion(100), 40);

    expect(questionModel(timed).answerSeconds).toBe(40);
    expect(questionModel(withAnswerSeconds(timed, null)).answerSeconds).toBeUndefined();
  });

  it('keeps a question’s parts in the schema’s order', () => {
    const question = withHostComment(withAnswers(newQuestion(100), ['A'], ['B']), 'Note');

    expect(childNames(question)).toEqual(['info', 'params', 'right', 'wrong']);
  });
});
