import type { ItemPath, QuestionSettings } from '@svoyak/siq/document';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { useItem } from '@/screens/editor/packEditing';
import { pointPicture } from '@/screens/editor/pointSpot';
import type { QuestionChange } from '@/screens/editor/questionChange';
import { SpotControls } from '@/screens/editor/SpotControls';
import { SpotWindow } from '@/screens/editor/SpotWindow';
import { type SpotEditing, useSpotEditing } from '@/screens/editor/useSpotEditing';
import { WithPicture } from '@/screens/editor/WithPicture';
import { PointMarks } from '@/screens/game/PointMarks';

/** The question's picture in the panel: a click puts the right spot there, and the corner
 *  button opens it large, to be exact on a detailed one. */
function SpotPicture({ url, editing }: { url: string; editing: SpotEditing }) {
  const { t } = useTranslation();
  const [enlarged, setEnlarged] = useState(false);
  const { ring, place, onShape } = editing;
  return (
    <div className="relative w-fit">
      <button
        type="button"
        aria-label={t('editor.question.spot')}
        className="relative block cursor-crosshair border-0 bg-transparent p-0"
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          place({
            x: (event.clientX - box.left) / box.width,
            y: (event.clientY - box.top) / box.height,
          });
        }}
      >
        <img
          src={url}
          alt=""
          className="block max-h-56 rounded-md"
          onLoad={({ currentTarget }) =>
            onShape(currentTarget.naturalWidth / currentTarget.naturalHeight)
          }
        />
        <PointMarks markers={[{ x: ring.x, y: ring.y, tone: 'right' }]} ring={ring} />
      </button>
      <IconButton
        icon="maximize"
        size="sm"
        label={t('editor.question.spotEnlarge')}
        className="absolute right-2 bottom-2 shadow-2"
        onClick={() => setEnlarged(true)}
      />
      {enlarged ? (
        <SpotWindow url={url} editing={editing} onClose={() => setEnlarged(false)} />
      ) : null}
    </div>
  );
}

/** A point question's right spot and tolerance: clicked on the question's picture, typed as
 *  fractions of it, or the circle's size dragged (D-120). */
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
  const editing = useSpotEditing(settings, change);
  const picture = question ? pointPicture(question) : null;
  return (
    <fieldset className="flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1 font-semibold font-ui text-fg-secondary text-xs">
        {t('editor.question.spot')}
        <span className="ml-2 font-normal text-fg-muted">{t('editor.question.spotHint')}</span>
      </legend>
      {picture ? (
        <WithPicture picture={picture}>
          {(url) => <SpotPicture url={url} editing={editing} />}
        </WithPicture>
      ) : (
        <p className="text-fg-muted text-sm">{t('editor.question.noPicture')}</p>
      )}
      <SpotControls editing={editing} />
    </fieldset>
  );
}
