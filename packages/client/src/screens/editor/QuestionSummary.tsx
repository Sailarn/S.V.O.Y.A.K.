import {
  checkPack,
  contentItemsAt,
  type ItemPath,
  itemView,
  moduleCellOf,
  QUESTION_TYPES,
  questionSettings,
  themeQuestionOf,
  type XmlElement,
} from '@svoyak/siq/document';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { samePath, useItem, usePack } from '@/screens/editor/packEditing';
import {
  ContentView,
  Lines,
  ModuleSummary,
  RightAnswer,
  Section,
} from '@/screens/editor/SummaryParts';
import { packFiles, useEditor } from '@/state/editor';

/** Whether a question asks anything yet: an empty one has nothing to check. */
export function asksSomething(question: XmlElement): boolean {
  return contentItemsAt(question, ['question'])
    .map(itemView)
    .some((view) => view.kind !== 'text' || view.value.trim() !== '');
}

/** Media and no text of its own: what the theme's question is put before (D-129). */
function onlyMedia(question: XmlElement): boolean {
  const views = contentItemsAt(question, ['question']).map(itemView);
  return (
    views.some((view) => view.kind !== 'text') &&
    !views.some((view) => view.kind === 'text' && view.value.trim() !== '')
  );
}

/** This question's warnings from the pack check. A missing file is left out: its own
 *  place in the card already says so. */
function useQuestionWarnings(path: ItemPath) {
  const { packId, document } = usePack();
  const pack = useEditor((state) => state.packs.find((each) => each.id === packId));
  return useMemo(() => {
    if (!pack) return [];
    return checkPack(document, packFiles(pack)).filter(
      (warning) =>
        warning.kind !== 'missingFile' && warning.path !== null && samePath(warning.path, path),
    );
  }, [document, pack, path]);
}

/** A question at a glance (D-126): what it asks, what is right and what is not, what is
 *  shown with the answer, the host's note and its warnings. Empty parts are left out. */
export function QuestionSummary({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const question = useItem(path);
  const theme = useItem(path.slice(0, 2));
  const warnings = useQuestionWarnings(path);
  if (!question) return null;
  const settings = questionSettings(question);
  const type = settings.type === '' ? 'simple' : settings.type;
  const known = QUESTION_TYPES.find((each) => each === type);
  const answerShown = contentItemsAt(question, ['answer']).length > 0;
  const themeLine = onlyMedia(question) && theme ? themeQuestionOf(theme) : '';
  const inWords = settings.answerType !== 'select' && settings.answerType !== 'point';
  const cell = moduleCellOf(question);

  return (
    <div className="flex flex-col gap-5">
      {type === 'simple' ? null : (
        <p className="font-semibold text-gold-400 text-sm">
          {known ? t(`editor.question.types.${known}`) : type}
        </p>
      )}
      {warnings.length ? (
        <ul className="flex flex-col gap-1">
          {warnings.map((warning) => (
            <li
              key={`${warning.kind}:${warning.detail}`}
              className="flex items-center gap-2 text-amber-300 text-sm"
            >
              <Icon name="info" size={14} />
              {t(`editor.check.${warning.kind}`, { detail: warning.detail })}
            </li>
          ))}
        </ul>
      ) : null}
      {cell ? <ModuleSummary moduleRef={cell.ref} /> : null}
      {asksSomething(question) ? (
        <Section title={t('editor.question.questionContent')}>
          {themeLine ? (
            <p className="text-fg">
              {themeLine}
              <span className="ml-2 text-fg-muted text-xs">{t('editor.summary.fromTheme')}</span>
            </p>
          ) : null}
          <ContentView question={question} place={['question']} />
        </Section>
      ) : null}
      {inWords && !settings.right.some((each) => each.trim()) ? null : (
        <Section title={t('editor.summary.answer')}>
          <RightAnswer question={question} settings={settings} />
        </Section>
      )}
      {settings.wrong.length ? (
        <Section title={t('editor.summary.wrong')}>
          <Lines lines={settings.wrong} className="text-fg-secondary" />
        </Section>
      ) : null}
      {answerShown ? (
        <Section title={t('editor.question.answerContent')}>
          <ContentView question={question} place={['answer']} />
        </Section>
      ) : null}
      {settings.hostComment.trim() ? (
        <Section title={t('editor.question.hostComment')}>
          <p className="whitespace-pre-wrap wrap-anywhere text-fg-secondary text-sm">
            {settings.hostComment}
          </p>
        </Section>
      ) : null}
    </div>
  );
}
