import { kindOfPath, type PackFile, type Pixels } from '@svoyak/siq/document';
import { useEffect, useMemo, useState } from 'react';
import { pixelsOf } from '@/lib/editor/mediaPixels';
import { type EditorPack, mediaFile } from '@/state/editor';

/** Each file's pixels once read, by its path and size: a file is read once a session. */
const measured = new Map<string, Pixels | null>();
/** How many files are read before the check is redrawn with them. */
const REDRAW_EVERY = 8;

function keyOf(file: PackFile): string {
  return `${file.path}|${file.size}`;
}

function measurableKind(path: string): 'image' | 'video' | null {
  const kind = kindOfPath(path);
  return kind === 'image' || kind === 'video' ? kind : null;
}

/** The files with the pixels of those read so far. */
export function withPixels(
  files: readonly PackFile[],
  pixels: ReadonlyMap<string, Pixels | null>,
): PackFile[] {
  return files.map((file) => {
    const known = pixels.get(keyOf(file));
    return known ? { ...file, pixels: known } : file;
  });
}

/** The pack's files with their pictures' and videos' sizes, read one by one in the background
 *  for the check's warnings (D-188). */
export function usePackPixels(pack: EditorPack, files: readonly PackFile[]): PackFile[] {
  const [readCount, setReadCount] = useState(0);

  useEffect(() => {
    let live = true;
    const waiting = files.filter((file) => measurableKind(file.path) && !measured.has(keyOf(file)));
    void (async () => {
      for (const [index, file] of waiting.entries()) {
        const kind = measurableKind(file.path);
        const blob = kind && (await mediaFile(pack, file.path));
        if (!live) return;
        measured.set(keyOf(file), kind && blob ? await pixelsOf(blob, kind) : null);
        const last = index === waiting.length - 1;
        if (live && (last || (index + 1) % REDRAW_EVERY === 0)) setReadCount(measured.size);
      }
    })();
    return () => {
      live = false;
    };
  }, [pack, files]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: redrawn as more files are read
  return useMemo(() => withPixels(files, measured), [files, readCount]);
}
