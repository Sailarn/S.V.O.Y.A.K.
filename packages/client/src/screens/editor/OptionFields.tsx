import {
  contentItemsAt,
  type ItemPath,
  insertContentItem,
  itemView,
  MAX_OPTIONS,
  MIN_OPTIONS,
  newMediaItem,
  newTextItem,
  optionLabels,
  type QuestionSettings,
  updateContentItem,
  withAnswers,
  withItemText,
  withOptionCount,
  type XmlElement,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { CommitField, SelectField } from '@/screens/editor/fields';
import { MediaMenu, MediaPreview } from '@/screens/editor/media';
import { useItem } from '@/screens/editor/packEditing';
import type { QuestionChange } from '@/screens/editor/questionChange';

/** The lettered options' texts and which one is right. */
export function OptionFields({
  path,
  settings,
  change,
}: {
  path: ItemPath;
  settings: QuestionSettings;
  change: QuestionChange;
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
