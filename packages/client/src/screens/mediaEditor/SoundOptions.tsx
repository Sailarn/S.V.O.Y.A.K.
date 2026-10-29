import { useTranslation } from 'react-i18next';
import { type MediaDraft, SOUND_MODES, type SoundMode } from '@/screens/mediaEditor/mediaDraft';
import { RangeList } from '@/screens/mediaEditor/RangeList';

const MODE_LABELS: Record<SoundMode, string> = {
  keep: 'mediaEditor.keepSound',
  all: 'mediaEditor.muteAll',
  stretches: 'mediaEditor.muteStretches',
};

/** The sound: kept, muted whole (a video only), or muted over stretches; a video's sound alone
 *  saved as audio. */
export function SoundOptions({
  draft,
  video,
  onChange,
}: {
  draft: MediaDraft;
  video: boolean;
  onChange: (patch: Partial<MediaDraft>) => void;
}) {
  const { t } = useTranslation();
  const modes = SOUND_MODES.filter((mode) => video || mode !== 'all');

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3 text-sm">
        {modes.map((mode) => (
          <label key={mode} className="flex items-center gap-1">
            <input
              type="radio"
              name="sound"
              checked={draft.sound === mode}
              onChange={() => onChange({ sound: mode })}
            />
            {t(MODE_LABELS[mode])}
          </label>
        ))}
      </div>
      {draft.sound === 'stretches' ? (
        <RangeList
          ranges={draft.mutes}
          addLabel={t('mediaEditor.addStretch')}
          onChange={(mutes) => onChange({ mutes })}
        />
      ) : null}
      {video && draft.sound !== 'all' ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.soundOnly}
            onChange={(event) => onChange({ soundOnly: event.target.checked })}
          />
          {t('mediaEditor.soundOnly')}
        </label>
      ) : null}
    </div>
  );
}
