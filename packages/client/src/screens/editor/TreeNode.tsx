import type { ItemPath } from '@svoyak/siq/document';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import {
  draggedPiece,
  isWithin,
  samePath,
  startDragging,
  usePack,
} from '@/screens/editor/packEditing';

/** One row of SIQuester's tree: a chevron for what is under it, its title (which selects
 *  it and opens its properties), and its actions at the right end, shown on hover or
 *  focus. A row can be dragged to another pack's tab, and takes a piece dropped from
 *  another pack (D-121); a jump to it opens the tree down to it. */
export function TreeNode({
  path,
  title,
  actions,
  details,
  children,
  defaultOpen = false,
}: {
  path: ItemPath;
  title: ReactNode;
  actions?: ReactNode;
  details: ReactNode;
  children?: ReactNode;
  defaultOpen?: boolean;
}) {
  const { t } = useTranslation();
  const { packId, selected, reveal, select, dropHere } = usePack();
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(false);
  const [dropping, setDropping] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const isSelected = selected !== null && samePath(selected, path);
  const leadsToSelected = selected !== null && isWithin(selected, path);

  // A jump (a warning, a search, a paste) opens the way down and shows the item; a row
  // already open stays as the person left it otherwise. The jumped-to row may only appear
  // once its theme opens, so a row that appears selected still takes the jump.
  const seenReveal = useRef(isSelected ? reveal - 1 : reveal);
  useEffect(() => {
    if (reveal === seenReveal.current) return;
    seenReveal.current = reveal;
    if (leadsToSelected) setOpen(true);
    if (isSelected) {
      setEditing(true);
      row.current?.scrollIntoView({ block: 'center' });
    }
  }, [reveal, leadsToSelected, isSelected]);

  const takesDrop = () => {
    const piece = draggedPiece();
    return piece !== null && piece.packId !== packId;
  };

  return (
    <li className="flex flex-col">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dragging is the mouse's way to move a piece; the keyboard's is Ctrl/Cmd+C and V */}
      <div
        ref={row}
        draggable={path.length > 0}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', '');
          startDragging({ packId, path });
        }}
        onDragEnd={() => startDragging(null)}
        onDragOver={(event) => {
          if (!takesDrop()) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(event) => {
          const piece = draggedPiece();
          setDropping(false);
          if (!piece || piece.packId === packId) return;
          event.preventDefault();
          startDragging(null);
          dropHere(piece, path);
        }}
        className={cn(
          'group flex min-h-9 items-center gap-1 rounded-sm pr-1 hover:bg-white/4',
          isSelected && 'bg-white/8',
          dropping && 'shadow-[inset_0_-2px_0_var(--accent)]',
        )}
      >
        {children === undefined ? (
          <span className="w-8 shrink-0" />
        ) : (
          <IconButton
            icon={open ? 'chevron-down' : 'chevron-right'}
            size="sm"
            variant="quiet"
            label={open ? t('editor.tree.collapse') : t('editor.tree.expand')}
            aria-expanded={open}
            onClick={() => setOpen((was) => !was)}
          />
        )}
        <button
          type="button"
          aria-expanded={editing}
          aria-current={isSelected ? 'true' : undefined}
          title={t('editor.tree.details')}
          className={cn(
            'flex min-w-0 flex-1 cursor-pointer items-baseline gap-3 rounded-sm border-0 bg-transparent px-1 py-1 text-left text-fg',
            (editing || isSelected) && 'text-gold-300',
          )}
          onClick={() => {
            select(path);
            setEditing((was) => !was);
          }}
        >
          {title}
        </button>
        <div className="flex shrink-0 gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
          {actions}
        </div>
      </div>
      {editing ? (
        <div className="mb-2 ml-9 flex max-w-2xl flex-col gap-3 rounded-md border border-line-subtle bg-surface-2 p-3">
          {details}
        </div>
      ) : null}
      {open && children !== undefined ? (
        <ul className="ml-4 flex flex-col border-line-subtle border-l pl-5">{children}</ul>
      ) : null}
    </li>
  );
}
