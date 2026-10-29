import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { extensionOf, type MediaSource } from '@/screens/mediaEditor/mediaDraft';

/** The file to edit: any sound or video from the disk — no pack is needed. */
export function SourcePicker({
  chosen,
  onPick,
}: {
  chosen: string | null;
  onPick: (source: MediaSource) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm" icon="folder-open" onClick={() => input.current?.click()}>
        {chosen ? t('mediaEditor.another') : t('mediaEditor.fromDisk')}
      </Button>
      <span className="min-w-0 truncate text-fg-secondary text-sm">
        {chosen ?? t('mediaEditor.choose')}
      </span>
      <input
        ref={input}
        type="file"
        accept="audio/*,video/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          const video = file.type.startsWith('video/');
          onPick({ name: file.name, file, video, extension: extensionOf(file.name) });
        }}
      />
    </div>
  );
}
