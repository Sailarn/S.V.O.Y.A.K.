import { MIN_POINT_TOLERANCE } from '@svoyak/protocol';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { CommitField, numberWithin } from '@/screens/editor/fields';
import type { SpotEditing } from '@/screens/editor/useSpotEditing';

/** Fine enough to aim with, coarse enough to drag. */
const TOLERANCE_STEP = 0.005;

/** A point question's right spot in numbers, and its circle's size to drag. */
export function SpotControls({ editing }: { editing: SpotEditing }) {
  const { t } = useTranslation();
  const sizeId = useId();
  const { ring, largest, place, resize, dragSize, dropSize } = editing;
  const field = 'min-w-20 flex-1';
  return (
    <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
      <CommitField
        key={`x:${ring.x}`}
        className={field}
        label={t('editor.question.spotX')}
        value={String(ring.x)}
        accept={numberWithin(0, 1)}
        onCommit={(x) => place({ x: Number(x), y: ring.y })}
      />
      <CommitField
        key={`y:${ring.y}`}
        className={field}
        label={t('editor.question.spotY')}
        value={String(ring.y)}
        accept={numberWithin(0, 1)}
        onCommit={(y) => place({ x: ring.x, y: Number(y) })}
      />
      <CommitField
        key={`d:${ring.tolerance}`}
        className={field}
        label={t('editor.question.deviation')}
        value={String(ring.tolerance)}
        accept={numberWithin(MIN_POINT_TOLERANCE, largest)}
        onCommit={(tolerance) => resize(Number(tolerance))}
      />
      <div className="flex min-w-64 flex-3 flex-col">
        <label htmlFor={sizeId} className="font-semibold font-ui text-fg-secondary text-xs/[1.2]">
          {t('editor.question.spotSize')}
        </label>
        <input
          id={sizeId}
          type="range"
          className="sv-range flex-none"
          min={MIN_POINT_TOLERANCE}
          max={largest}
          step={TOLERANCE_STEP}
          value={ring.tolerance}
          onChange={(event) => dragSize(Number(event.target.value))}
          onPointerUp={dropSize}
          onKeyUp={dropSize}
          onBlur={dropSize}
        />
      </div>
    </div>
  );
}
