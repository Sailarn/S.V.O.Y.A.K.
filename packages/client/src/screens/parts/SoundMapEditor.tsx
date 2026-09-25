import {
  type CustomSoundId,
  DEFAULT_SOUND_MAP,
  isCustomSound,
  MAX_OWN_SOUNDS,
  SOUND_LIBRARY,
  SOUND_MOMENTS,
  type SoundChoice,
  type SoundMap,
  type SoundMoment,
} from '@svoyak/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { type PlayingSound, playSound } from '@/lib/sound/soundBoard';
import type { SoundRefusal } from '@/net/sounds';
import { useOwnSounds } from '@/state/ownSounds';
import { useSettings } from '@/state/settings';

const NO_SOUND = '';
const AUDIO_FILES = '.mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav';

/** Which sound each moment of the game plays (D-89), for the host: at creation and mid-game.
 *  Every moment lists the whole library, the host's own sounds (D-90), or no sound at all,
 *  with a ▶ to hear the choice — one at a time. Below, the host's own sounds: added from a
 *  file, kept in this browser, removed with ✕. */
export function SoundMapEditor({
  map,
  onChange,
}: {
  map: SoundMap;
  onChange: (map: SoundMap) => void;
}) {
  const { t } = useTranslation();
  const volume = useSettings((state) => state.volume);
  const own = useOwnSounds((state) => state.sounds);
  const ensureOnServer = useOwnSounds((state) => state.ensureOnServer);
  const choose = (moment: SoundMoment, sound: SoundChoice | null) => {
    if (sound && isCustomSound(sound)) ensureOnServer(sound);
    onChange({ ...map, [moment]: sound });
  };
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
  const togglePreview = (moment: SoundMoment, sound: SoundChoice) => {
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

  // A host's sound gone from this browser — set on another device — still shows as chosen.
  const ownIds = new Set<string>(own.map((sound) => sound.id));
  const elsewhere = new Set(
    SOUND_MOMENTS.map((moment) => map[moment]).filter(
      (sound): sound is CustomSoundId => !!sound && isCustomSound(sound) && !ownIds.has(sound),
    ),
  );

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1.5">
        {SOUND_MOMENTS.map((moment) => {
          const sound = map[moment];
          return (
            <li key={moment} className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm">
                {t(`sounds.moments.${moment}`)}
              </span>
              <select
                value={sound ?? NO_SOUND}
                aria-label={t(`sounds.moments.${moment}`)}
                onChange={(event) => {
                  if (previewing === moment) stopPreview();
                  choose(
                    moment,
                    event.target.value === NO_SOUND ? null : (event.target.value as SoundChoice),
                  );
                }}
                className="w-44 min-w-0 shrink rounded-sm border border-line bg-surface-2 px-2 py-1.5 text-sm text-fg phone:w-36"
              >
                <option value={NO_SOUND}>{t('sounds.none')}</option>
                <optgroup label={t('sounds.librarySet')}>
                  {SOUND_LIBRARY.map((choice) => (
                    <option key={choice} value={choice}>
                      {t(`sounds.library.${choice}`)}
                    </option>
                  ))}
                </optgroup>
                {own.length > 0 || elsewhere.size > 0 ? (
                  <optgroup label={t('sounds.own')}>
                    {own.map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {choice.name}
                      </option>
                    ))}
                    {[...elsewhere].map((choice) => (
                      <option key={choice} value={choice}>
                        {t('sounds.ownElsewhere')}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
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
      <OwnSounds
        onRemove={(id) => {
          stopPreview();
          const reset = SOUND_MOMENTS.filter((moment) => map[moment] === id);
          if (reset.length === 0) return;
          onChange({
            ...map,
            ...Object.fromEntries(reset.map((moment) => [moment, DEFAULT_SOUND_MAP[moment]])),
          });
        }}
      />
    </div>
  );
}

/** The host's own sounds (D-90): each with ✕, and a button to add another. A removed sound
 *  hands its moments back to their defaults (`onRemove`). */
function OwnSounds({ onRemove }: { onRemove: (id: CustomSoundId) => void }) {
  const { t } = useTranslation();
  const { sounds, add, remove } = useOwnSounds();
  const fileInput = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const [refusal, setRefusal] = useState<SoundRefusal | null>(null);

  const addFile = async (file: File) => {
    setAdding(true);
    setRefusal(await add(file));
    setAdding(false);
  };

  return (
    <section className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold">{t('sounds.own')}</h3>
        <Button
          size="sm"
          icon="plus"
          disabled={adding || sounds.length >= MAX_OWN_SOUNDS}
          onClick={() => fileInput.current?.click()}
        >
          {t('sounds.add')}
        </Button>
      </div>
      <p className="text-sm text-fg-muted">{t('sounds.ownHint', { limit: MAX_OWN_SOUNDS })}</p>
      {refusal ? <p className="text-sm text-red-300">{t(`sounds.refused.${refusal}`)}</p> : null}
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
                onClick={() => {
                  onRemove(sound.id);
                  remove(sound.id);
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}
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
