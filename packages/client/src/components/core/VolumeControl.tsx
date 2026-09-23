import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { Slider } from '@/components/forms/Slider';
import { cn } from '@/lib/cn';

export interface VolumeControlProps {
  /** 0–100. Zero is mute; there is no separate mute button that could disagree. */
  level: number;
  onChange: (level: number) => void;
  /** Render the slider in place (settings) instead of behind the speaker button. */
  inline?: boolean;
  className?: string;
}

/** The speaker glyph is the level meter: both arcs when loud, one when quiet, none plus
 *  a strike when muted. */
function speakerFor(level: number): IconName {
  if (level === 0) return 'volume';
  return level <= 50 ? 'volume-1' : 'volume-2';
}

/** Closes the popover on a press anywhere outside it. */
function useCloseOnOutsidePress(open: boolean, close: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPress = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', onPress);
    return () => document.removeEventListener('pointerdown', onPress);
  }, [open, close]);
  return containerRef;
}

/** One general volume (handoff: VolumeControl). In the app bar it is the speaker button,
 *  with the slider in a popover hanging under it — two taps to change it from anywhere. */
export function VolumeControl({ level, onChange, inline = false, className }: VolumeControlProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useCloseOnOutsidePress(open, () => setOpen(false));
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
    <div ref={containerRef} className={cn('relative flex', className)}>
      <button
        type="button"
        aria-label={muted ? t('settings.volumeOff') : t('settings.volumeLevel', { level })}
        aria-expanded={open}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className={cn(
          'relative flex size-8 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-white/6 hover:text-fg phone:size-10',
          muted && 'text-fg-muted',
          open && 'bg-white/6 text-fg',
        )}
      >
        <Icon name={speakerFor(level)} size={18} />
        {muted ? (
          <span className="absolute inset-x-2 top-1/2 h-px rotate-[-26deg] rounded-full bg-red-300" />
        ) : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label={t('settings.volume')}
          className="absolute top-full right-0 z-20 mt-1 w-60 rounded-md border border-line bg-surface-2 p-3 shadow-2"
        >
          {slider}
        </div>
      ) : null}
    </div>
  );
}
