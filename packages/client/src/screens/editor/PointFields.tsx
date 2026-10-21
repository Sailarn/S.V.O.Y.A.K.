import {
  contentItemsAt,
  DEFAULT_DEVIATION,
  type ItemPath,
  itemView,
  type QuestionSettings,
  withPointAnswer,
  type XmlElement,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { CommitField, decimalNumber } from '@/screens/editor/fields';
import { MediaPreview } from '@/screens/editor/media';
import { useItem } from '@/screens/editor/packEditing';
import type { QuestionChange } from '@/screens/editor/questionChange';

/** The question's own picture, which a point question is answered on. */
function questionPicture(question: XmlElement): string | null {
  const picture = contentItemsAt(question, ['question'])
    .map(itemView)
    .find((view) => view.kind === 'image' && view.inPack);
  return picture?.value ?? null;
}

/** A point question's right spot and tolerance: clicked on the question's picture, or
 *  typed as fractions of it (D-120). */
export function PointFields({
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
