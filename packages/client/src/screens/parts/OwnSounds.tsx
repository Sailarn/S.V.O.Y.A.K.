import { MAX_OWN_SOUNDS } from '@svoyak/protocol';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { saveFile } from '@/lib/saveFile';
import type { ImportRefusal } from '@/lib/sound/soundSetFile';
import { useSoundSet } from '@/state/soundSet';
import type { SoundRefusal } from '@/state/soundSetConfig';

const AUDIO_FILES = '.mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav';

const SOUND_SET_FILE_NAME = 'svoyak-sounds.zip';

/** The device's sounds (D-103): each with ✕, a button to add another, and the whole set
 *  exported to a zip, or imported from one. A removed sound leaves every moment it played
 *  for silent (`onRemove`); an imported set replaces what the moments play (`onImported`). */
export function OwnSounds({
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
