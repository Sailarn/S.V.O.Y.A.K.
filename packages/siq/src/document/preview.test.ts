import { describe, expect, it } from 'vitest';
import { newQuestion } from './factories.ts';
import { questionModel } from './preview.ts';
import { withAnswers, withAnswerType } from './question.ts';

describe('questionModel', () => {
  it('reads one question the way the game reads it', () => {
    const question = withAnswers(withAnswerType(newQuestion(300), 'select'), ['B'], []);

    const model = questionModel(question);

    expect(model.price).toBe(300);
    expect(model.options?.map((option) => option.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(model.right).toEqual(['B']);
  });
});
