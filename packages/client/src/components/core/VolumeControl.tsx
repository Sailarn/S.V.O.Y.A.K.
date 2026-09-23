import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/forms/Slider';
import { cn } from '@/lib/cn';

export interface VolumeControlProps {
  /** 0–100. Zero is mute; there is no separate mute button that could disagree. */
  level: number;
  onChange: (level: number) => void;
  className?: string;
}

/** The overall volume, in settings (handoff: VolumeControl). Media has no control of its
 *  own here: a question's audio and video follow the player's own controls (D-65); this is
 *  for the game's own sounds. */
export function VolumeControl({ level, onChange, className }: VolumeControlProps) {
  const { t } = useTranslation();

  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-1.5', className)}>
      <span className="sv-label">
        {level === 0 ? t('settings.volumeMuted') : t('settings.volumeOn')}
      </span>
      <Slider
        value={level}
        min={0}
        max={100}
        step={5}
        suffix="%"
        aria-label={t('settings.volume')}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}
