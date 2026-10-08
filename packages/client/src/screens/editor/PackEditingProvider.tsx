import { updateItem } from '@svoyak/siq/document';
import { type ReactNode, useMemo } from 'react';
import { PackContext, type PackEditing } from '@/screens/editor/packEditing';
import { type EditorPack, mediaFile, mediaNames, useEditor } from '@/state/editor';

/** The open pack, for every part of the editor that reads or changes it: the tree, the
 *  tiles, the side panel. */
export function PackEditingProvider({ pack, children }: { pack: EditorPack; children: ReactNode }) {
  const edit = useEditor((state) => state.edit);
  const addMedia = useEditor((state) => state.addMedia);
  const selectItem = useEditor((state) => state.selectItem);
  const moveTo = useEditor((state) => state.moveTo);
  const document = pack.history.present;
  const editing = useMemo<PackEditing>(
    () => ({
      document,
      change: (next) => edit(pack.id, next),
      changeItem: (path, change) => edit(pack.id, updateItem(document, path, change)),
      media: {
        names: (kind) => mediaNames(pack, kind),
        file: (path) => mediaFile(pack, path),
        add: (kind, file) => addMedia(pack.id, kind, file),
      },
      packId: pack.id,
      selected: pack.selected,
      reveal: pack.reveal,
      select: (path) => selectItem(pack.id, path),
      dropHere: (piece, target) => void moveTo(piece.packId, piece.path, pack.id, target),
    }),
    [document, edit, addMedia, selectItem, moveTo, pack],
  );
  return <PackContext.Provider value={editing}>{children}</PackContext.Provider>;
}
