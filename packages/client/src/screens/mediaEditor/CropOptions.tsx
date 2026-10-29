import type { CropRect } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { FrameSize } from '@/screens/mediaEditor/CropFrame';

/** Whether the crop is being drawn, the rectangle so far, and a way back to the whole frame. */
export function CropOptions({
  size,
  cropping,
  crop,
}: {
  size: FrameSize;
  cropping: { on: boolean; toggle: (on: boolean) => void };
  crop: { rect: CropRect | null; onChange: (rect: CropRect | null) => void };
}) {
  const { t } = useTranslation();
  const shown = crop.rect ?? size;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={cropping.on}
          onChange={(event) => cropping.toggle(event.target.checked)}
        />
        {t('mediaEditor.crop')}
      </label>
      {cropping.on ? (
        <span className="text-fg-muted text-xs">{t('mediaEditor.cropHint')}</span>
      ) : null}
      <div className="flex items-center gap-2">
        <span className="font-mono text-fg-secondary">
          {t('mediaEditor.cropSize', { width: shown.width, height: shown.height })}
        </span>
        <Button
          size="sm"
          icon="refresh-cw"
          disabled={!crop.rect}
          onClick={() => crop.onChange(null)}
        >
          {t('mediaEditor.cropReset')}
        </Button>
      </div>
    </div>
  );
}
