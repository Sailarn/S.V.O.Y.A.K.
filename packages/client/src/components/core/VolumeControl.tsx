import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { Slider } from '@/components/forms/Slider';
import { cn } from '@/lib/cn';

export interface VolumeControlProps {
  /** 0–100. Zero is mute; there is no separate mute button that could disagree. */
  level: number;
  onChange: (level: number) => void;
  /** Render the slider in place (settings) instead of behind a trigger. */
  inline?: boolean;
  className?: string;
}

/** The speaker glyph is the level meter: both arcs when loud, one when quiet, none plus
 *  a strike when muted. */
function speakerFor(level: number): IconName {
  if (level === 0) return 'volume';
  return level <= 50 ? 'volume-1' : 'volume-2';
}

export function VolumeControl({ level, onChange, inline = false, className }: VolumeControlProps) {
  const { t } = useTranslation();
  const muted = level === 0;

  const slider = (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="sv-label">{muted ? t('settings.volumeMuted') : t('settings.volumeOn')}</span>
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

  if (inline) return <div className={cn('w-full', className)}>{slider}</div>;

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <span aria-hidden className={cn('relative flex text-fg-secondary', muted && 'text-fg-muted')}>
        <Icon name={speakerFor(level)} size={18} />
        {muted ? (
          <span className="absolute inset-x-0 top-1/2 h-px rotate-[-26deg] rounded-full bg-red-300" />
        ) : null}
      </span>
      {slider}
    </div>
  );
}
