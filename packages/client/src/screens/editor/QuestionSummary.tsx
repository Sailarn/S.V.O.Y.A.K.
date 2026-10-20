import {
  type ContentPlace,
  checkPack,
  contentItemsAt,
  DEFAULT_DEVIATION,
  type ItemPath,
  itemView,
  moduleCellOf,
  optionLabels,
  QUESTION_TYPES,
  type QuestionSettings,
  questionSettings,
  themeQuestionOf,
  type XmlElement,
} from '@svoyak/siq/document';
import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { detectLanguage } from '@/i18n';
import { LinkedMedia, MediaPreview } from '@/screens/editor/media';
import { samePath, useItem, usePack } from '@/screens/editor/packEditing';
import { usePackModule } from '@/screens/editor/usePackModule';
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold font-ui text-fg-secondary text-xs">{title}</h3>
      {children}
    </section>
  );
}

/** A place's content as it reads: texts, pictures, sounds and videos in order. */
function ContentView({ question, place }: { question: XmlElement; place: ContentPlace }) {
  const { t } = useTranslation();
  return (
    <>
      {contentItemsAt(question, place)
        .map(itemView)
        .map((view, index) => {
          // An item is its place in the content; two may read the same.
          const key = index;
          if (view.kind === 'text') {
            return (
              <p key={key} className="whitespace-pre-wrap text-fg">
                {view.value}
              </p>
            );
          }
          if (!view.inPack) {
            return (
              <div key={key} className="flex flex-col gap-2">
                <p className="break-all text-amber-300 text-sm">
                  {t('editor.question.link', { url: view.value })}
                </p>
                <LinkedMedia kind={view.kind} url={view.value} />
              </div>
            );
          }
          return <MediaPreview key={key} kind={view.kind} name={view.value} zoomable />;
        })}
    </>
  );
}

function Lines({ lines, className }: { lines: string[]; className: string }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two answers may read the same
        <li key={index} className={className}>
          {line}
        </li>
      ))}
    </ul>
  );
}

/** The right answer, as the question is answered: in words, by an option, or by a spot. */
function RightAnswer({ question, settings }: { question: XmlElement; settings: QuestionSettings }) {
  const { t } = useTranslation();
  if (settings.answerType === 'select') {
    return (
      <ul className="flex flex-col gap-2">
        {optionLabels(question).map((label) => {
          const right = settings.right.includes(label);
          return (
            <li key={label} className="flex items-start gap-3">
              <span className={right ? 'font-bold text-green-400' : 'text-fg-muted'}>
                {label}
                {right ? <Icon name="check" size={14} className="ml-1 inline" /> : null}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <ContentView question={question} place={['answerOptions', label]} />
              </div>
            </li>
          );
        })}
      </ul>
    );
  }
  if (settings.answerType === 'point') {
    const [x = '0.5', y = '0.5'] = (settings.right[0] ?? '').split(',').map((part) => part.trim());
    return (
      <p className="text-fg">
        {t('editor.summary.spot', { x, y, deviation: settings.deviation ?? DEFAULT_DEVIATION })}
      </p>
    );
  }
  return <Lines lines={settings.right} className="font-semibold text-green-400" />;
}

/** The module a cell is played by, at a glance: its name, what it is, how it looks. */
function ModuleSummary({ moduleRef }: { moduleRef: string }) {
  const { t, i18n } = useTranslation();
  const { packId } = usePack();
  const read = usePackModule(packId, moduleRef);
  if (!read) return null;
  if (!read.ok) {
    return (
      <p className="text-amber-300 text-sm">{t('editor.module.broken', { ref: moduleRef })}</p>
    );
  }
  const { manifest, screenshot } = read.bundle;
  const language = detectLanguage([i18n.language]);
  return (
    <Section title={t('editor.summary.module')}>
      <p className="font-semibold text-fg">
        {manifest.name[language]}
        <span className="ml-2 font-mono text-fg-muted text-xs">{manifest.version}</span>
      </p>
      {manifest.description ? (
        <p className="whitespace-pre-wrap text-fg-secondary text-sm">
          {manifest.description[language]}
        </p>
      ) : null}
      {screenshot ? (
        <img
          src={screenshot}
          alt={t('editor.summary.screenshot')}
          className="max-h-80 w-fit max-w-full rounded-md border border-line-subtle object-contain"
        />
      ) : null}
    </Section>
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
          <p className="whitespace-pre-wrap text-fg-secondary text-sm">{settings.hostComment}</p>
        </Section>
      ) : null}
    </div>
  );
}
