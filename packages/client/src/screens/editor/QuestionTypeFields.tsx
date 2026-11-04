import {
  type NumberSet,
  QUESTION_TYPES,
  type QuestionSettings,
  type QuestionType,
  RANGED_TYPES,
  SECRET_TYPES,
  type SelectionMode,
  withPriceRange,
  withQuestionType,
  withSecretTheme,
  withSelectionMode,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/forms/Switch';
import { CommitField, SelectField, wholeNumber } from '@/screens/editor/fields';
import type { QuestionChange } from '@/screens/editor/questionChange';

/** The types a module cell may play as (D-193): one player's, settled before the module
 *  starts — never everyone's at once, nor a cat that asks nothing. */
export const MODULE_CELL_TYPES: readonly QuestionType[] = [
  'simple',
  'secret',
  'secretPublicPrice',
  'stake',
  'noRisk',
];

/** A question's type, and what its type asks for: a secret's theme, a stake's range. */
export function TypeFields({
  settings,
  change,
  types = QUESTION_TYPES,
}: {
  settings: QuestionSettings;
  change: QuestionChange;
  /** The types offered; every one by default. */
  types?: readonly QuestionType[];
}) {
  const { t } = useTranslation();
  const type = settings.type === '' ? 'simple' : settings.type;
  const known = types.find((each) => each === type);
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
          ...types.map((each) => ({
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

function SecretFields({
  settings,
  change,
}: {
  settings: QuestionSettings;
  change: QuestionChange;
}) {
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
function PriceRangeFields({ range, change }: { range: NumberSet | null; change: QuestionChange }) {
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
