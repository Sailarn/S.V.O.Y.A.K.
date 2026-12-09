import { type QuestionSettings, withNumberAnswer } from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { CommitField, decimalNumber } from '@/screens/editor/fields';
import type { QuestionChange } from '@/screens/editor/questionChange';

/** A number question's right number and how far off a guess may be and still count
 *  (SIGame's `answerDeviation`; none means exactly). */
export function NumberFields({
  settings,
  change,
}: {
  settings: QuestionSettings;
  change: QuestionChange;
}) {
  const { t } = useTranslation();
  const right = settings.right[0] ?? '0';
  const deviation = String(settings.deviation ?? 0);
  const write = (next: { right?: string; deviation?: string }) =>
    change((question) =>
      withNumberAnswer(question, Number(next.right ?? right), Number(next.deviation ?? deviation)),
    );
  return (
    <div className="grid grid-cols-2 gap-3">
      <CommitField
        key={`right:${right}`}
        label={t('editor.question.numberRight')}
        value={right}
        accept={decimalNumber}
        onCommit={(value) => write({ right: value })}
      />
      <CommitField
        key={`deviation:${deviation}`}
        label={t('editor.question.numberDeviation')}
        value={deviation}
        accept={decimalNumber}
        onCommit={(value) => write({ deviation: value })}
      />
    </div>
  );
}
