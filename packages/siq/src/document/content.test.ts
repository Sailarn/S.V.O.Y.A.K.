import { describe, expect, it } from 'vitest';
import {
  contentItemsAt,
  insertContentItem,
  itemView,
  moveContentItem,
  newMediaItem,
  newTextItem,
  removeContentItem,
  timeSpan,
  updateContentItem,
  withItemPlacement,
  withItemSeconds,
  withItemText,
  withItemWait,
} from './content.ts';
import { newQuestion } from './factories.ts';
import { questionModel } from './preview.ts';
import { withAnswerType } from './question.ts';

const QUESTION = ['question'] as const;
const ANSWER = ['answer'] as const;

describe('content items', () => {
  it('reads the empty text a new question has', () => {
    const items = contentItemsAt(newQuestion(100), QUESTION);

    expect(items.map(itemView)).toEqual([
      {
        kind: 'text',
        value: '',
        inPack: false,
        placement: 'screen',
        seconds: null,
        waitForFinish: true,
      },
    ]);
  });

  it('writes text and media the game plays in order', () => {
    const question = insertContentItem(
      updateContentItem(newQuestion(100), QUESTION, 0, (item) =>
        withItemText(item, 'Look & listen'),
      ),
      QUESTION,
      1,
      newMediaItem('image', 'boat.png'),
    );

    expect(questionModel(question).prompt).toEqual([
      {
        kind: 'text',
        value: 'Look & listen',
        source: 'inline',
        placement: 'screen',
        waitForFinish: true,
      },
      {
        kind: 'image',
        value: 'boat.png',
        source: 'pack',
        placement: 'screen',
        waitForFinish: true,
      },
    ]);
  });

  it('writes an answer’s content, made when the question had none', () => {
    const question = insertContentItem(newQuestion(100), ANSWER, 0, newTextItem('Because'));

    expect(questionModel(question).answerContent.map((item) => item.value)).toEqual(['Because']);
  });

  it('sets placement, duration and waiting, and clears them back to SIGame’s defaults', () => {
    const sound = withItemWait(
      withItemSeconds(withItemPlacement(newMediaItem('audio', 'tune.mp3'), 'background'), 7.5),
      false,
    );
    const question = insertContentItem(newQuestion(100), QUESTION, 1, sound);

    expect(questionModel(question).prompt[1]).toMatchObject({
      placement: 'background',
      seconds: 7.5,
      waitForFinish: false,
    });
    expect(
      itemView(withItemWait(withItemSeconds(withItemPlacement(sound, 'screen'), null), true)),
    ).toMatchObject({ placement: 'screen', seconds: null, waitForFinish: true });
  });

  it('moves and removes items', () => {
    const question = insertContentItem(newQuestion(100), QUESTION, 1, newTextItem('Second'));

    const moved = moveContentItem(question, QUESTION, 1, -1);
    const removed = removeContentItem(moved, QUESTION, 1);

    expect(contentItemsAt(moved, QUESTION).map((item) => itemView(item).value)).toEqual([
      'Second',
      '',
    ]);
    expect(contentItemsAt(removed, QUESTION).map((item) => itemView(item).value)).toEqual([
      'Second',
    ]);
  });

  it('edits an option’s content, inside its group', () => {
    const lettered = withAnswerType(newQuestion(100), 'select');

    const written = updateContentItem(lettered, ['answerOptions', 'B'], 0, (item) =>
      withItemText(item, 'Lviv'),
    );

    expect(
      questionModel(written).options?.find((option) => option.label === 'B')?.content[0]?.value,
    ).toBe('Lviv');
  });
});

describe('timeSpan', () => {
  it('writes seconds as SIGame’s time span', () => {
    expect([timeSpan(5), timeSpan(75), timeSpan(3725), timeSpan(2.5)]).toEqual([
      '00:00:05',
      '00:01:15',
      '01:02:05',
      '00:00:02.5',
    ]);
  });
});
