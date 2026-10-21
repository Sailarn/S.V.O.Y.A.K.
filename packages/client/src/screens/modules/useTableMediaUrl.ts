import type { ModuleMedia } from '@svoyak/protocol';
import { useEffect, useState } from 'react';

/** One of the pack's audio files, by name, as a file — for a table played from the editor. */
export type PackAudio = (file: string) => Promise<Blob | null>;

/** Where the module's media is at the test table: its own asset, or the editor's pack file —
 *  none at «Тест модуля», which has no pack. */
export function useTableMediaUrl(
  media: ModuleMedia | null,
  assets: Record<string, string>,
  packAudio: PackAudio | undefined,
): string | null {
  const source = media?.source;
  const asset = source && 'asset' in source ? (assets[source.asset] ?? null) : null;
  const file = source && 'file' in source ? source.file : null;
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  useEffect(() => {
    setFileUrl(null);
    if (!file || !packAudio) return;
    let current = true;
    let made = '';
    void packAudio(file).then((blob) => {
      if (!current || !blob) return;
      made = URL.createObjectURL(blob);
      setFileUrl(made);
    });
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file, packAudio]);
  return asset ?? fileUrl;
}
