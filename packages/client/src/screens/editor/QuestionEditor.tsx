import {
  ANSWER_TYPES,
  type AnswerType,
  type ItemPath,
  moduleCellOf,
  type QuestionSettings,
  questionSettings,
  withAnswerSeconds,
  withAnswers,
  withAnswerType,
  withHostComment,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { ContentList } from '@/screens/editor/ContentList';
import {
  CommitArea,
  CommitField,
  CommitLines,
  SelectField,
  wholeNumber,
} from '@/screens/editor/fields';
import { ModuleCellFields } from '@/screens/editor/ModuleCellFields';
import { NumberFields } from '@/screens/editor/NumberFields';
import { OptionFields } from '@/screens/editor/OptionFields';
import { PointFields } from '@/screens/editor/PointFields';
import { useItem, usePack } from '@/screens/editor/packEditing';
import { MODULE_CELL_TYPES, TypeFields } from '@/screens/editor/QuestionTypeFields';
import type { QuestionChange } from '@/screens/editor/questionChange';

function AnsweringFields({
  path,
  settings,
  change,
}: {
  path: ItemPath;
  settings: QuestionSettings;
  change: QuestionChange;
}) {
  const { t } = useTranslation();
  const answerType = settings.answerType === '' ? 'text' : settings.answerType;
  const known = ANSWER_TYPES.find((each) => each === answerType);
  const labels: Record<AnswerType, string> = {
    text: t('editor.question.answerText'),
    select: t('editor.question.answerSelect'),
    point: t('editor.question.answerPoint'),
    number: t('editor.question.answerNumber'),
  };
  return (
    <>
      {known ? (
        <SelectField<AnswerType>
          label={t('editor.question.answering')}
          value={known}
          options={ANSWER_TYPES.map((each) => ({ value: each, label: labels[each] }))}
          onChange={(chosen) => change((question) => withAnswerType(question, chosen))}
        />
      ) : (
        <p className="text-amber-300 text-sm">
          {t('editor.question.unknown', { type: answerType })}
        </p>
      )}
      {known === 'select' ? <OptionFields path={path} settings={settings} change={change} /> : null}
      {known === 'point' ? <PointFields path={path} settings={settings} change={change} /> : null}
      {known === 'number' ? <NumberFields settings={settings} change={change} /> : null}
      {known === 'text' ? (
        <CommitLines
          label={t('editor.question.right')}
          values={settings.right}
          onCommit={(right) => change((question) => withAnswers(question, right, settings.wrong))}
        />
      ) : null}
      <CommitLines
        label={t('editor.question.wrong')}
        values={settings.wrong}
        onCommit={(wrong) => change((question) => withAnswers(question, settings.right, wrong))}
      />
    </>
  );
}

/** Everything inside a question (D-120), in SIQuester's order: its type, its content, how
 *  it is answered, the host's note and the time. */
export function QuestionEditor({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { changeItem } = usePack();
  const question = useItem(path);
  if (!question) return null;
  const settings = questionSettings(question);
  const change: QuestionChange = (edit) => changeItem(path, edit);
  const answerSeconds = settings.answerSeconds === null ? '' : String(settings.answerSeconds);

  // A module cell is its module's: its forms say everything there is to say (D-153), but for
  // the question type it plays as, which runs its own steps before the module starts (D-193).
  if (moduleCellOf(question)) {
    return (
      <div className="flex flex-col gap-3">
        <ModuleCellFields path={path} />
        <TypeFields settings={settings} change={change} types={MODULE_CELL_TYPES} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ModuleCellFields path={path} />
      <TypeFields settings={settings} change={change} />
      <ContentList path={path} place={['question']} title={t('editor.question.questionContent')} />
      <AnsweringFields path={path} settings={settings} change={change} />
      <ContentList path={path} place={['answer']} title={t('editor.question.answerContent')} />
      <CommitArea
        key={`comment:${settings.hostComment}`}
        label={t('editor.question.hostComment')}
        value={settings.hostComment}
        onCommit={(comment) => change((each) => withHostComment(each, comment))}
      />
      <CommitField
        key={`seconds:${answerSeconds}`}
        label={`${t('editor.question.answerSeconds')} · ${t('editor.question.answerSecondsHint')}`}
        value={answerSeconds}
        inputMode="numeric"
        accept={(draft) => (draft.trim() === '' ? '' : wholeNumber(draft))}
        className="w-64"
        onCommit={(value) =>
          change((each) => withAnswerSeconds(each, value === '' ? null : Number(value)))
        }
      />
    </div>
  );
}
