import { MAX_OWN_SOUNDS, SOUND_MOMENTS } from '@svoyak/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { saveFile } from '@/lib/saveFile';
import { type PlayingSound, playSound } from '@/lib/sound/soundBoard';
import type { ImportRefusal } from '@/lib/sound/soundSetFile';
import { useSettings } from '@/state/settings';
import { useSoundSet } from '@/state/soundSet';
import type { DeviceSound, SoundRefusal } from '@/state/soundSetConfig';

const NO_SOUND = '';
const AUDIO_FILES = '.mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav';
/** The menu music's own row, beside the game's moments. */
const MENU_MUSIC_ROW = 'menuMusic';
const SOUND_SET_FILE_NAME = 'svoyak-sounds.zip';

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

/** The device's sounds (D-103): each with ✕, a button to add another, and the whole set
 *  exported to a zip, or imported from one. A removed sound leaves every moment it played
 *  for silent (`onRemove`); an imported set replaces what the moments play (`onImported`). */
function OwnSounds({
  onRemove,
  onImported,
}: {
  onRemove: (id: string) => void;
  onImported: () => void;
}) {
  const { t } = useTranslation();
  const { sounds, add, exportSet, importSet } = useSoundSet();
  const fileInput = useRef<HTMLInputElement>(null);
  const setInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<SoundRefusal | null>(null);
  const [imported, setImported] = useState<ImportRefusal | 'failed' | 'done' | null>(null);

  const addFile = async (file: File) => {
    setBusy(true);
    setImported(null);
    setRefusal(await add(file));
    setBusy(false);
  };
  const importFile = async (file: File) => {
    setBusy(true);
    setRefusal(null);
    const outcome = await importSet(file);
    setImported(outcome ?? 'done');
    setBusy(false);
    if (outcome === null) onImported();
  };
  const exportFile = async () => {
    setBusy(true);
    saveFile(await exportSet(), SOUND_SET_FILE_NAME, 'application/zip');
    setBusy(false);
  };

  return (
    <section className="flex flex-col gap-2 border-line border-t pt-3">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 font-semibold text-sm">{t('sounds.own')}</h3>
        <Button
          size="sm"
          icon="plus"
          disabled={busy || sounds.length >= MAX_OWN_SOUNDS}
          onClick={() => fileInput.current?.click()}
        >
          {t('sounds.add')}
        </Button>
      </div>
      <p className="text-fg-muted text-sm">{t('sounds.ownHint', { limit: MAX_OWN_SOUNDS })}</p>
      {refusal ? <p className="text-red-300 text-sm">{t(`sounds.refused.${refusal}`)}</p> : null}
      {imported ? (
        <p className={imported === 'done' ? 'text-green-400 text-sm' : 'text-red-300 text-sm'}>
          {t(`sounds.imported.${imported}`)}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon="upload" disabled={busy} onClick={() => setInput.current?.click()}>
          {t('sounds.import')}
        </Button>
        {/* Once there is something to lose, the way to keep it (D-103). */}
        {sounds.length > 0 ? (
          <>
            <Button size="sm" icon="download" disabled={busy} onClick={() => void exportFile()}>
              {t('sounds.export')}
            </Button>
            <span className="text-fg-muted text-xs">{t('sounds.exportHint')}</span>
          </>
        ) : null}
      </div>
      {sounds.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {sounds.map((sound) => (
            <li key={sound.id} className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm">{sound.name}</span>
              <IconButton
                icon="x"
                label={t('sounds.remove', { name: sound.name })}
                variant="quiet"
                size="sm"
                onClick={() => onRemove(sound.id)}
              />
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={setInput}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importFile(file);
        }}
      />
      <input
        ref={fileInput}
        type="file"
        accept={AUDIO_FILES}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void addFile(file);
        }}
      />
    </section>
  );
}
