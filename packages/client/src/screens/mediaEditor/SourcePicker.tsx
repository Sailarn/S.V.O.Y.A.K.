import { mediaPath } from '@svoyak/siq/document';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { extensionOf, type MediaSource } from '@/screens/mediaEditor/mediaDraft';
import { type EditorPack, mediaFile, mediaNames } from '@/state/editor';

const KINDS = ['audio', 'video'] as const;

/** The file to edit: one of the pack's sounds or videos, or one from the disk. */
export function SourcePicker({
  pack,
  chosen,
  onPick,
}: {
  pack: EditorPack;
  chosen: string | null;
  onPick: (source: MediaSource) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const paths = KINDS.flatMap((kind) =>
    mediaNames(pack, kind).map((name) => ({ kind, path: mediaPath(kind, name) })),
  );

  const pickFromPack = async (path: string) => {
    const found = paths.find((each) => each.path === path);
    const file = found ? await mediaFile(pack, path) : null;
    if (!found || !file) return;
    onPick({ name: path, file, video: found.kind === 'video', extension: extensionOf(path) });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={t('mediaEditor.fromPack')}
        value={chosen ?? ''}
        className="min-h-9 min-w-0 flex-1 rounded-sm border border-line bg-sunken px-2 text-sm"
        onChange={(event) => void pickFromPack(event.target.value)}
      >
        <option value="" disabled>
          {t('mediaEditor.choose')}
        </option>
        {paths.map(({ path }) => (
          <option key={path} value={path}>
            {path}
          </option>
        ))}
      </select>
      <Button size="sm" icon="folder-open" onClick={() => input.current?.click()}>
        {t('mediaEditor.fromDisk')}
      </Button>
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
