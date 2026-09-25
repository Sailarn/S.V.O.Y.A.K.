import {
  SOUND_LIBRARY,
  SOUND_MOMENTS,
  type SoundId,
  type SoundMap,
  type SoundMoment,
} from '@svoyak/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { type PlayingSound, playSound } from '@/lib/sound/soundBoard';
import { useSettings } from '@/state/settings';

const NO_SOUND = '';

/** Which sound each moment of the game plays (D-89), for the host: at creation and mid-game.
 *  Every moment lists the whole library, or no sound at all, with a ▶ to hear the choice —
 *  one at a time. */
export function SoundMapEditor({
  map,
  onChange,
}: {
  map: SoundMap;
  onChange: (map: SoundMap) => void;
}) {
  const { t } = useTranslation();
  const volume = useSettings((state) => state.volume);
  const choose = (moment: SoundMoment, sound: SoundId | null) =>
    onChange({ ...map, [moment]: sound });
  // One preview at a time: another ▶ stops it, its own button (⏹ while it plays) too, and
  // so does closing the list.
  const [previewing, setPreviewing] = useState<SoundMoment | null>(null);
  const preview = useRef<PlayingSound | null>(null);
  const stopPreview = useCallback(() => {
    preview.current?.stop();
    preview.current = null;
    setPreviewing(null);
  }, []);
  useEffect(() => stopPreview, [stopPreview]);
  const togglePreview = (moment: SoundMoment, sound: SoundId) => {
    const wasPlaying = previewing === moment;
    stopPreview();
    if (wasPlaying) return;
    const playing = playSound(sound, volume / 100, {
      onEnded: () => {
        if (preview.current !== playing) return;
        preview.current = null;
        setPreviewing(null);
      },
    });
    preview.current = playing;
    setPreviewing(moment);
  };

  return (
    <ul className="flex flex-col gap-1.5">
      {SOUND_MOMENTS.map((moment) => {
        const sound = map[moment];
        return (
          <li key={moment} className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{t(`sounds.moments.${moment}`)}</span>
            <select
              value={sound ?? NO_SOUND}
              aria-label={t(`sounds.moments.${moment}`)}
              onChange={(event) => {
                if (previewing === moment) stopPreview();
                choose(
                  moment,
                  event.target.value === NO_SOUND ? null : (event.target.value as SoundId),
                );
              }}
              className="w-44 min-w-0 shrink rounded-sm border border-line bg-surface-2 px-2 py-1.5 text-sm text-fg phone:w-36"
            >
              <option value={NO_SOUND}>{t('sounds.none')}</option>
              {SOUND_LIBRARY.map((choice) => (
                <option key={choice} value={choice}>
                  {t(`sounds.library.${choice}`)}
                </option>
              ))}
            </select>
            <IconButton
              icon={previewing === moment ? 'square' : 'play'}
              label={previewing === moment ? t('sounds.stop') : t('sounds.preview')}
              variant="quiet"
              size="sm"
              disabled={!sound}
              onClick={() => {
                if (sound) togglePreview(moment, sound);
              }}
            />
          </li>
        );
      })}
    </ul>
  );
}
