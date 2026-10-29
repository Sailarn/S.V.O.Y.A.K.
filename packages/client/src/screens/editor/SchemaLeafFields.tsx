import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { CommitArea, SelectField } from '@/screens/editor/fields';
import { MediaMenu } from '@/screens/editor/MediaMenu';

/** The pack's audio files by name, for a `pack-audio` field to choose from. */
export const PackAudioFiles = createContext<readonly string[]>([]);

/** A `pack-audio` field: one of the pack's audio files, or none — or a new one, added to the
 *  pack from disk right here, as a question's own sound is. */
export function PackAudioField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { t } = useTranslation();
  const files = useContext(PackAudioFiles);
  const chosen = typeof value === 'string' ? value : '';
  // A file no longer in the pack still shows, so the author sees what the cell names.
  const names = chosen && !files.includes(chosen) ? [chosen, ...files] : files;
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <SelectField
          label={label}
          value={chosen}
          options={[
            { value: '', label: t('editor.module.noAudio') },
            ...names.map((name) => ({ value: name, label: name })),
          ]}
          onChange={onChange}
        />
      </div>
      <MediaMenu
        kind="audio"
        icon="volume-2"
        label={t('editor.question.addAudio')}
        onChosen={onChange}
      />
    </div>
  );
}

/** What the schema doesn't describe in fields, as JSON: committed only when it reads. */
export function JsonField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const text = JSON.stringify(value ?? null, null, 2);
  return (
    <CommitArea
      key={text}
      label={label}
      value={text}
      onCommit={(draft) => {
        try {
          onChange(JSON.parse(draft));
        } catch {
          // Not JSON: nothing changes; the field shows the old value again.
        }
      }}
    />
  );
}
