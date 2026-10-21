import { SOUND_MOMENTS } from '@svoyak/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { type PlayingSound, playSound } from '@/lib/sound/soundBoard';
import { OwnSounds } from '@/screens/parts/OwnSounds';
import { useSettings } from '@/state/settings';
import { useSoundSet } from '@/state/soundSet';
import type { DeviceSound } from '@/state/soundSetConfig';

const NO_SOUND = '';
/** The menu music's own row, beside the game's moments. */
const MENU_MUSIC_ROW = 'menuMusic';
/** One row: what it is for, the sound it plays — one of the device's, or none — and a ▶ to
 *  hear it. */
function SoundRow({
  label,
  chosen,
  sounds,
  previewing,
  onChoose,
  onPreview,
}: {
  label: string;
  chosen: DeviceSound | undefined;
  sounds: DeviceSound[];
  previewing: boolean;
  onChoose: (id: string | null) => void;
  onPreview: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex min-w-0 items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
      <select
        value={chosen?.id ?? NO_SOUND}
        aria-label={label}
        onChange={(event) => onChoose(event.target.value === NO_SOUND ? null : event.target.value)}
        className="w-44 min-w-0 shrink rounded-sm border border-line bg-surface-2 px-2 py-1.5 text-sm text-fg phone:w-36"
      >
        <option value={NO_SOUND}>{t('sounds.none')}</option>
        {sounds.map((sound) => (
          <option key={sound.id} value={sound.id}>
            {sound.name}
          </option>
        ))}
      </select>
      <IconButton
        icon={previewing ? 'square' : 'play'}
        label={previewing ? t('sounds.stop') : t('sounds.preview')}
        variant="quiet"
        size="sm"
        disabled={!chosen}
        onClick={onPreview}
      />
    </li>
  );
}

/** The device's own sound set (D-89, D-103), for the host: at creation and mid-game. Every
 *  moment of the game, and the menu music, plays one of the device's sounds or none, with a
 *  ▶ to hear it — one at a time; below, the sounds themselves, added from a file, removed
 *  with ✕. The set is the device's and outlives the room; `onMappingChange` is told when
 *  what the moments play changed, for the room to follow. */
export function SoundMapEditor({ onMappingChange }: { onMappingChange?: () => void }) {
  const { t } = useTranslation();
  const volume = useSettings((state) => state.volume);
  const { sounds, config, setMoment, setMenuMusic } = useSoundSet();
  const soundOf = (id: string | null) => sounds.find((sound) => sound.id === id);

  // One preview at a time: another ▶ stops it, its own button (⏹ while it plays) too, and
  // so does closing the list.
  const [previewing, setPreviewing] = useState<string | null>(null);
  const preview = useRef<PlayingSound | null>(null);
  const stopPreview = useCallback(() => {
    preview.current?.stop();
    preview.current = null;
    setPreviewing(null);
  }, []);
  useEffect(() => stopPreview, [stopPreview]);
  const togglePreview = (row: string, sound: DeviceSound | undefined) => {
    const wasPlaying = previewing === row;
    stopPreview();
    if (wasPlaying || !sound) return;
    const playing = playSound({ kind: 'device', id: sound.id, file: sound.file }, volume / 100, {
      onEnded: () => {
        if (preview.current !== playing) return;
        preview.current = null;
        setPreviewing(null);
      },
    });
    preview.current = playing;
    setPreviewing(row);
  };

  return (
    <div className="flex flex-col gap-4">
      {sounds.length === 0 ? <p className="text-fg-muted text-sm">{t('sounds.noneYet')}</p> : null}
      <ul className="flex flex-col gap-1.5">
        {SOUND_MOMENTS.map((moment) => (
          <SoundRow
            key={moment}
            label={t(`sounds.moments.${moment}`)}
            chosen={soundOf(config.moments[moment])}
            sounds={sounds}
            previewing={previewing === moment}
            onChoose={(id) => {
              if (previewing === moment) stopPreview();
              setMoment(moment, id);
              onMappingChange?.();
            }}
            onPreview={() => togglePreview(moment, soundOf(config.moments[moment]))}
          />
        ))}
      </ul>
      <ul className="flex flex-col gap-1.5 border-line border-t pt-3">
        <SoundRow
          label={t('sounds.menuMusic')}
          chosen={soundOf(config.menuMusic)}
          sounds={sounds}
          previewing={previewing === MENU_MUSIC_ROW}
          onChoose={(id) => {
            if (previewing === MENU_MUSIC_ROW) stopPreview();
            setMenuMusic(id);
          }}
          onPreview={() => togglePreview(MENU_MUSIC_ROW, soundOf(config.menuMusic))}
        />
      </ul>
      <OwnSounds
        onImported={() => onMappingChange?.()}
        onRemove={(id) => {
          stopPreview();
          const used = SOUND_MOMENTS.some((moment) => config.moments[moment] === id);
          useSoundSet.getState().remove(id);
          if (used) onMappingChange?.();
        }}
      />
    </div>
  );
}
