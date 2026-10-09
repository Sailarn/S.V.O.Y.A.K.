import type { ItemPath } from '@svoyak/siq/document';
import { type DragEvent, useState } from 'react';
import { draggedPiece, startDragging, usePack } from '@/screens/editor/packEditing';

/** What makes an element take a piece dragged from another pack (D-121): dropped on it, the
 *  piece lands after `target`, the same as a paste would. `dropping` while one hovers. */
export function useDropTarget(target: ItemPath): {
  dropping: boolean;
  handlers: {
    onDragOver: (event: DragEvent) => void;
    onDragLeave: () => void;
    onDrop: (event: DragEvent) => void;
  };
} {
  const { packId, dropHere } = usePack();
  const [dropping, setDropping] = useState(false);
  const fromElsewhere = () => {
    const piece = draggedPiece();
    return piece !== null && piece.packId !== packId ? piece : null;
  };
  return {
    dropping,
    handlers: {
      onDragOver: (event) => {
        if (!fromElsewhere()) return;
        event.preventDefault();
        setDropping(true);
      },
      onDragLeave: () => setDropping(false),
      onDrop: (event) => {
        const piece = fromElsewhere();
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
