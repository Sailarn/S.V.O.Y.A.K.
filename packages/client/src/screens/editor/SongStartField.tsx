import { mediaPath } from '@svoyak/siq/document';
import { useContext, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { CommitField, decimalNumber } from '@/screens/editor/fields';
import { usePackFileUrl } from '@/screens/editor/media';
import { ChosenSong } from '@/screens/editor/songFields';

/** Seconds to the tenth: what an ear can place. */
const TENTHS = 10;

const toTenths = (seconds: number) => Math.round(seconds * TENTHS) / TENTHS;

/** The song itself, to find the start in by ear: «Почати звідси» takes where it is now,
 *  «Прослухати з початку» plays it from the start as it stands. */
function StartPicker({
  song,
  start,
  onChange,
}: {
  song: string;
  start: number;
  onChange: (seconds: number) => void;
}) {
  const { t } = useTranslation();
  const { url } = usePackFileUrl(mediaPath('audio', song));
  const player = useRef<HTMLAudioElement>(null);
  if (!url) return null;

  const listen = () => {
    const audio = player.current;
    if (!audio) return;
    audio.currentTime = start;
    void audio.play();
  };

  return (
    <div className="flex flex-col gap-2">
      {/* biome-ignore lint/a11y/useMediaCaption: a pack's own song, played to its author */}
      <audio ref={player} controls src={url} className="w-full" title={song} />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          icon="crosshair"
          onClick={() => onChange(toTenths(player.current?.currentTime ?? 0))}
        >
          {t('editor.module.startHere')}
        </Button>
        <Button size="sm" icon="play" onClick={listen}>
          {t('editor.module.listenFromStart')}
        </Button>
      </div>
    </div>
  );
}

/** Where in its song a module starts playing (`pack-audio-start`), in seconds: typed, or
 *  picked by ear in the song chosen beside it. */
export function SongStartField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { t } = useTranslation();
  const song = useContext(ChosenSong);
  const start = typeof value === 'number' ? value : 0;
  const text = String(start);

  return (
    <div className="flex flex-col gap-2">
      <CommitField
        key={text}
        label={label}
        value={text}
        inputMode="numeric"
        className="w-48"
        accept={(draft) => {
          const accepted = decimalNumber(draft);
          return accepted !== null && Number(accepted) >= 0 ? accepted : null;
        }}
        onCommit={(accepted) => onChange(toTenths(Number(accepted)))}
      />
      {song ? (
        <StartPicker song={song} start={start} onChange={onChange} />
      ) : (
        <p className="text-fg-muted text-xs">{t('editor.module.chooseSongFirst')}</p>
      )}
    </div>
  );
}
