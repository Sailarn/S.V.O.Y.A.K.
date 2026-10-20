import {
  ANSWER_TYPES,
  type AnswerType,
  contentItemsAt,
  DEFAULT_DEVIATION,
  type ItemPath,
  insertContentItem,
  itemView,
  MAX_OPTIONS,
  MIN_OPTIONS,
  moduleCellOf,
  type NumberSet,
  newMediaItem,
  newTextItem,
  optionLabels,
  QUESTION_TYPES,
  type QuestionSettings,
  type QuestionType,
  questionSettings,
  RANGED_TYPES,
  SECRET_TYPES,
  type SelectionMode,
  updateContentItem,
  withAnswerSeconds,
  withAnswers,
  withAnswerType,
  withHostComment,
  withItemText,
  withOptionCount,
  withPointAnswer,
  withPriceRange,
  withQuestionType,
  withSecretTheme,
  withSelectionMode,
  type XmlElement,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Switch } from '@/components/forms/Switch';
import { ContentList } from '@/screens/editor/ContentList';
import {
  CommitArea,
  CommitField,
  CommitLines,
  decimalNumber,
  SelectField,
  wholeNumber,
} from '@/screens/editor/fields';
import { ModuleCellFields } from '@/screens/editor/ModuleCellFields';
import { MediaMenu, MediaPreview } from '@/screens/editor/media';
import { useItem, usePack } from '@/screens/editor/packEditing';

type Change = (edit: (question: XmlElement) => XmlElement) => void;

function TypeFields({ settings, change }: { settings: QuestionSettings; change: Change }) {
  const { t } = useTranslation();
  const type = settings.type === '' ? 'simple' : settings.type;
  const known = QUESTION_TYPES.find((each) => each === type);
  return (
    <>
      {known ? null : (
        <p className="text-amber-300 text-sm">{t('editor.question.unknown', { type })}</p>
      )}
      <SelectField<QuestionType | ''>
        label={t('editor.question.type')}
        value={known ?? ''}
        options={[
          ...(known ? [] : [{ value: '' as const, label: '—' }]),
          ...QUESTION_TYPES.map((each) => ({
            value: each,
            label: t(`editor.question.types.${each}`),
          })),
        ]}
        onChange={(chosen) => {
          if (chosen !== '') change((question) => withQuestionType(question, chosen));
        }}
      />
      {SECRET_TYPES.includes(type) ? <SecretFields settings={settings} change={change} /> : null}
      {RANGED_TYPES.includes(type) ? (
        <PriceRangeFields range={settings.price} change={change} />
      ) : null}
    </>
  );
}

function SecretFields({ settings, change }: { settings: QuestionSettings; change: Change }) {
  const { t } = useTranslation();
  return (
    <>
      {settings.type === 'secretNoQuestion' ? null : (
        <CommitField
          key={settings.theme}
          label={`${t('editor.question.theme')} · ${t('editor.question.themeHint')}`}
          value={settings.theme}
          onCommit={(theme) => change((question) => withSecretTheme(question, theme))}
        />
      )}
      <SelectField<SelectionMode>
        label={t('editor.question.selection')}
        value={settings.selectionMode ?? 'exceptCurrent'}
        options={[
          { value: 'exceptCurrent', label: t('editor.question.selectionExceptCurrent') },
          { value: 'any', label: t('editor.question.selectionAny') },
        ]}
        onChange={(mode) => change((question) => withSelectionMode(question, mode))}
      />
    </>
  );
}

/** A cat's or a stake's price: the question's own, or a range to pick from. */
function PriceRangeFields({ range, change }: { range: NumberSet | null; change: Change }) {
  const { t } = useTranslation();
  const set = (patch: Partial<NumberSet>) =>
    change((question) =>
      withPriceRange(question, { ...(range ?? { minimum: 0, maximum: 0, step: 0 }), ...patch }),
    );
  return (
    <>
      <Switch
        label={range ? t('editor.question.priceRange') : t('editor.question.noRange')}
        checked={range !== null}
        onChange={(ranged) =>
          change((question) =>
            withPriceRange(question, ranged ? { minimum: 100, maximum: 500, step: 100 } : null),
          )
        }
      />
      {range ? (
        <div className="grid grid-cols-3 gap-3">
          {(['minimum', 'maximum', 'step'] as const).map((part) => (
            <CommitField
              key={`${part}:${range[part]}`}
              label={t(`editor.question.${part}`)}
              value={String(range[part])}
              inputMode="numeric"
              accept={wholeNumber}
              onCommit={(value) => set({ [part]: Number(value) })}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

/** The lettered options' texts and which one is right. */
function OptionFields({
  path,
  settings,
  change,
}: {
  path: ItemPath;
  settings: QuestionSettings;
  change: Change;
}) {
  const { t } = useTranslation();
  const question = useItem(path);
  if (!question) return null;
  const labels = optionLabels(question);
  const counts = Array.from({ length: MAX_OPTIONS - MIN_OPTIONS + 1 }, (_, index) =>
    String(index + MIN_OPTIONS),
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label={t('editor.question.optionCount')}
          value={String(labels.length)}
          options={counts.map((count) => ({ value: count, label: count }))}
          onChange={(count) => change((each) => withOptionCount(each, Number(count)))}
        />
        <SelectField
          label={t('editor.question.rightOption')}
          value={settings.right[0] ?? ''}
          options={labels.map((label) => ({ value: label, label }))}
          onChange={(label) => change((each) => withAnswers(each, [label], settings.wrong))}
        />
      </div>
      {labels.map((label) => {
        const place = ['answerOptions', label];
        const [first] = contentItemsAt(question, place);
        const view = first ? itemView(first) : null;
        // An option is one text or one picture: setting it replaces what it was.
        const setOption = (item: XmlElement) =>
          change((each) =>
            first
              ? updateContentItem(each, place, 0, () => item)
              : insertContentItem(each, place, 0, item),
          );
        if (view?.kind === 'image') {
          return (
            <div key={label} className="flex items-start gap-3">
              <span className="w-6 pt-1 font-semibold text-fg-secondary">{label}</span>
              <MediaPreview kind="image" name={view.value} />
              <Button size="sm" onClick={() => setOption(newTextItem(''))}>
                {t('editor.question.useText')}
              </Button>
            </div>
          );
        }
        if (view && view.kind !== 'text') {
          return (
            <p key={label} className="text-fg-secondary text-sm">
              {label}: {view.value}
            </p>
          );
        }
        const text = view?.value ?? '';
        return (
          <div key={label} className="flex items-end gap-2">
            <CommitField
              key={`${label}:${text}`}
              label={label}
              value={text}
              className="flex-1"
              onCommit={(value) =>
                first
                  ? change((each) =>
                      updateContentItem(each, place, 0, (item) => withItemText(item, value)),
                    )
                  : setOption(newTextItem(value))
              }
            />
            <MediaMenu
              kind="image"
              icon="image"
              label={t('editor.question.usePicture')}
              onChosen={(name) => setOption(newMediaItem('image', name))}
            />
          </div>
        );
      })}
    </>
  );
}

/** The question's own picture, which a point question is answered on. */
function questionPicture(question: XmlElement): string | null {
  const picture = contentItemsAt(question, ['question'])
    .map(itemView)
    .find((view) => view.kind === 'image' && view.inPack);
  return picture?.value ?? null;
}

/** A point question's right spot and tolerance: clicked on the question's picture, or
 *  typed as fractions of it (D-120). */
function PointFields({
  path,
  settings,
  change,
}: {
  path: ItemPath;
  settings: QuestionSettings;
  change: Change;
}) {
  const { t } = useTranslation();
  const question = useItem(path);
  const picture = question ? questionPicture(question) : null;
  const [x = '0.5', y = '0.5'] = (settings.right[0] ?? '').split(',').map((part) => part.trim());
  const deviation = settings.deviation ?? DEFAULT_DEVIATION;
  const write = (next: { x?: string; y?: string; deviation?: string }) =>
    change((question) =>
      withPointAnswer(
        question,
        Number(next.x ?? x),
        Number(next.y ?? y),
        Number(next.deviation ?? deviation),
      ),
    );
  return (
    <fieldset className="flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1 font-semibold font-ui text-fg-secondary text-xs">
        {t('editor.question.spot')}
        <span className="ml-2 font-normal text-fg-muted">{t('editor.question.spotHint')}</span>
      </legend>
      {picture ? (
        <MediaPreview
          kind="image"
          name={picture}
          onPictureClick={(clickedX, clickedY) =>
            write({ x: String(clickedX), y: String(clickedY) })
          }
        >
          <span
            className="pointer-events-none absolute aspect-square -translate-1/2 rounded-full border-2 border-gold-300 bg-white/10"
            style={{
              left: `${Number(x) * 100}%`,
              top: `${Number(y) * 100}%`,
              width: `${deviation * 200}%`,
            }}
          />
        </MediaPreview>
      ) : (
        <p className="text-fg-muted text-sm">{t('editor.question.noPicture')}</p>
      )}
      <div className="grid grid-cols-3 gap-3">
        <CommitField
          key={`x:${x}`}
          label={t('editor.question.spotX')}
          value={x}
          accept={decimalNumber}
          onCommit={(value) => write({ x: value })}
        />
        <CommitField
          key={`y:${y}`}
          label={t('editor.question.spotY')}
          value={y}
          accept={decimalNumber}
          onCommit={(value) => write({ y: value })}
        />
        <CommitField
          key={`d:${deviation}`}
          label={t('editor.question.deviation')}
          value={String(deviation)}
          accept={decimalNumber}
          onCommit={(value) => write({ deviation: value })}
        />
      </div>
    </fieldset>
  );
}

function AnsweringFields({
  path,
  settings,
  change,
}: {
  path: ItemPath;
  settings: QuestionSettings;
  change: Change;
}) {
  const { t } = useTranslation();
  const answerType = settings.answerType === '' ? 'text' : settings.answerType;
  const known = ANSWER_TYPES.find((each) => each === answerType);
  const labels: Record<AnswerType, string> = {
    text: t('editor.question.answerText'),
    select: t('editor.question.answerSelect'),
    point: t('editor.question.answerPoint'),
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
  const change: Change = (edit) => changeItem(path, edit);
  const answerSeconds = settings.answerSeconds === null ? '' : String(settings.answerSeconds);

  // A module cell is its module's: its forms say everything there is to say (D-153).
  if (moduleCellOf(question)) {
    return (
      <div className="flex flex-col gap-3">
        <ModuleCellFields path={path} />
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
        key={settings.hostComment}
        label={t('editor.question.hostComment')}
        value={settings.hostComment}
        onCommit={(comment) => change((each) => withHostComment(each, comment))}
      />
      <CommitField
        key={answerSeconds}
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
