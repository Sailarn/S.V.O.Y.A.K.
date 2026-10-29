import type { MediaEdit } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { editPart, partName } from '@/lib/editor/mediaEdit';
import type { MediaSource } from '@/screens/mediaEditor/mediaDraft';
import { useEditor } from '@/state/editor';

type Line = { ok: true; name: string } | { ok: false; reason: string };

/** Saves each part into the pack, one after another on the server's ffmpeg, and says what
 *  became of each. */
export function SaveParts({
  packId,
  source,
  edits,
}: {
  packId: string;
  source: MediaSource;
  edits: MediaEdit[] | null;
}) {
  const { t } = useTranslation();
  const addMedia = useEditor((state) => state.addMedia);
  const [done, setDone] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const save = async (all: MediaEdit[]) => {
    setLines([]);
    for (const [index, edit] of all.entries()) {
      setDone(index);
      try {
        const { part, extension } = await editPart(source.file, edit);
        const kind = edit.video && !edit.soundOnly ? 'video' : 'audio';
        const name = await addMedia(
          packId,
          kind,
          new File([part], partName(source.name, index, extension)),
        );
        const line: Line = name ? { ok: true, name } : { ok: false, reason: '—' };
        setLines((earlier) => [...earlier, line]);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        setLines((earlier) => [...earlier, { ok: false, reason }]);
      }
    }
    setDone(null);
  };

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="primary"
        icon="scissors"
        disabled={!edits || done !== null}
        onClick={() => edits && void save(edits)}
      >
        {done === null
          ? t('mediaEditor.save', { count: edits?.length ?? 0 })
          : t('mediaEditor.saving', { done: done + 1, count: edits?.length ?? 0 })}
      </Button>
      {edits ? null : <span className="text-red-300 text-sm">{t('mediaEditor.badRange')}</span>}
      <ul className="flex flex-col gap-1 text-sm">
        {lines.map((line, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: one line per part, in order
          <li key={index} className={line.ok ? 'text-green-300' : 'text-red-300'}>
            {line.ok
              ? t('mediaEditor.saved', { name: line.name })
              : t('mediaEditor.failed', { reason: line.reason })}
          </li>
        ))}
      </ul>
    </div>
  );
}
