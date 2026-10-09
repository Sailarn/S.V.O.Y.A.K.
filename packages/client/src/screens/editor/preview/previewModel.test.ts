import { parseXml, questionModel, rootOf } from '@svoyak/siq/document';
import { describe, expect, it } from 'vitest';
import { previewPhases, previewReveal } from '@/screens/editor/preview/previewModel';

function model(xml: string) {
  return questionModel(rootOf(parseXml(xml)));
}

describe('previewPhases', () => {
  it('steps through each content step, then the time to answer, then the answer', () => {
    const question = model(
      '<question price="100"><params><param name="question" type="content"><item>One</item><item>Two</item></param></params><right><answer>A</answer></right></question>',
    );

    expect(previewPhases(question)).toEqual([
      { kind: 'question', step: 0 },
      { kind: 'question', step: 1 },
      { kind: 'timer' },
      { kind: 'answer' },
    ]);
  });

  it('shows a question with no content as one empty step', () => {
    const question = model('<question price="100"><right><answer>A</answer></right></question>');

    expect(previewPhases(question)[0]).toEqual({ kind: 'question', step: 0 });
  });
});

describe('previewReveal', () => {
  it('reveals the right answers, the answer’s content and the author’s comment', () => {
    const question = model(
      '<question price="100"><info><comments>Why</comments></info><params><param name="question" type="content"><item>Q</item></param><param name="answer" type="content"><item>Because</item></param></params><right><answer>A</answer></right></question>',
    );

    const { reveal, ring } = previewReveal(question);

    expect(reveal).toEqual({
      right: ['A'],
      content: [
        {
          kind: 'text',
          value: 'Because',
          source: 'inline',
          placement: 'screen',
          waitForFinish: true,
        },
      ],
      comment: 'Why',
    });
    expect(ring).toBeNull();
  });

  it('rings the right spot of a point question at its tolerance', () => {
    const question = model(
      '<question price="100"><params><param name="question" type="content"><item type="image" isRef="True">p.jpg</item></param><param name="answerType">point</param><param name="answerDeviation">0.1</param></params><right><answer>0.25,0.5</answer></right></question>',
    );

    const { reveal, ring } = previewReveal(question);

    expect(reveal.point).toEqual({ x: 0.25, y: 0.5 });
    expect(ring).toMatchObject({ x: 0.25, y: 0.5, tolerance: 0.1 });
  });
});
