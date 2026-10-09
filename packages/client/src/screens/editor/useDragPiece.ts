import type { ItemPath } from '@svoyak/siq/document';
import { type DragEvent, useState } from 'react';
import { pasteTarget } from '@/lib/editor/placement';
import {
  draggedPiece,
  isWithin,
  samePath,
  startDragging,
  usePack,
} from '@/screens/editor/packEditing';

/** What makes an element take a dragged piece — from another pack (D-121) or from this one
 *  (D-125): dropped on it, the piece lands after `target`, the same as a paste would. Only
 *  where it has a place; never onto itself or into what it holds. `dropping` while one
 *  hovers. */
export function useDropTarget(target: ItemPath): {
  dropping: boolean;
  handlers: {
    onDragOver: (event: DragEvent) => void;
    onDragLeave: () => void;
    onDrop: (event: DragEvent) => void;
  };
} {
  const { packId, document, dropHere } = usePack();
  const [dropping, setDropping] = useState(false);
  const takes = () => {
    const piece = draggedPiece();
    if (!piece || !pasteTarget(document, piece.path.length, target)) return null;
    const ownPack = piece.packId === packId;
    if (ownPack && (samePath(piece.path, target) || isWithin(target, piece.path))) return null;
    return piece;
  };
  return {
    dropping,
    handlers: {
      onDragOver: (event) => {
        if (!takes()) return;
        event.preventDefault();
        setDropping(true);
      },
      onDragLeave: () => setDropping(false),
      onDrop: (event) => {
        const piece = takes();
        setDropping(false);
        if (!piece) return;
        event.preventDefault();
        startDragging(null);
        dropHere(piece, target);
      },
    },
  };
}

/** What makes a round, theme or question draggable onto another pack's tab, and a place a
 *  piece from another pack can be dropped. */
export function useDragPiece(path: ItemPath): ReturnType<typeof useDropTarget> & {
  dragHandlers: {
    draggable: boolean;
    onDragStart: (event: DragEvent) => void;
    onDragEnd: () => void;
  };
} {
  const { packId } = usePack();
  const drop = useDropTarget(path);
  return {
    ...drop,
    dragHandlers: {
      draggable: path.length > 0,
      onDragStart: (event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', '');
        startDragging({ packId, path });
      },
      onDragEnd: () => startDragging(null),
    },
  };
}
