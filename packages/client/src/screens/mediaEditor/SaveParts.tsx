import type { MediaEdit } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { editPart, partName } from '@/lib/editor/mediaEdit';
import { saveBlob } from '@/lib/saveFile';
import type { MediaSource } from '@/screens/mediaEditor/mediaDraft';

type Line = { ok: true; name: string; part: Blob } | { ok: false; reason: string };

/** Makes each part on the server's ffmpeg, one after another, and hands each to the disk as
 *  it is ready; a part already made can be saved again. */
export function SaveParts({ source, edits }: { source: MediaSource; edits: MediaEdit[] | null }) {
  const { t } = useTranslation();
  const [done, setDone] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const save = async (all: MediaEdit[]) => {
    setLines([]);
    for (const [index, edit] of all.entries()) {
      setDone(index);
      try {
        const { part, extension } = await editPart(source.file, edit);
        const name = partName(source.name, index, extension);
        saveBlob(part, name);
        setLines((earlier) => [...earlier, { ok: true, name, part }]);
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
        icon="download"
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
          <li key={index} className="flex min-w-0 items-center gap-2">
            {line.ok ? (
              <>
                <span className="min-w-0 flex-1 truncate text-green-300">
                  {t('mediaEditor.saved', { name: line.name })}
                </span>
                <Button size="sm" variant="ghost" onClick={() => saveBlob(line.part, line.name)}>
                  {t('mediaEditor.saveAgain')}
                </Button>
              </>
            ) : (
              <span className="text-red-300">
                {t('mediaEditor.failed', { reason: line.reason })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
