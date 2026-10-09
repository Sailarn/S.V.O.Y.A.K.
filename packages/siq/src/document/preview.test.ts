import { describe, expect, it } from 'vitest';
import { insertContentItem, newMediaItem, removeContentItem } from './content.ts';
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

  it("puts its theme's question before media with no text, as the game does", () => {
    const pictured = insertContentItem(
      removeContentItem(newQuestion(100), ['question'], 0),
      ['question'],
      0,
      newMediaItem('image', 'a.png'),
    );

    const model = questionModel(pictured, 'Хто це & що?');

    expect(model.prompt.map((item) => item.value)).toEqual(['Хто це & що?', 'a.png']);
  });
});
