import { packTitle } from '@svoyak/siq/document';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { draggedPiece } from '@/screens/editor/packEditing';
import { type EditorPack, isDirty } from '@/state/editor';

/** «+» after the tabs: a new pack, or one from disk (D-124). */
function NewOrOpenMenu({ onNew, onOpen }: { onNew: () => void; onOpen: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const menuRef = useCloseOnOutsidePress<HTMLDivElement>(open, close);
  useEscapeKey(close);
  const item = (label: string, onClick: () => void) => (
    <button
      type="button"
      className="cursor-pointer rounded-sm border-0 bg-transparent px-3 py-2 text-left text-fg text-sm hover:bg-white/6"
      onClick={() => {
        close();
        onClick();
      }}
    >
      {label}
    </button>
  );
  return (
    <div ref={menuRef} className="relative mb-1">
      <IconButton
        icon="plus"
        size="sm"
        variant="quiet"
        label={t('editor.tabsMenu.label')}
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      />
      {open ? (
        <div className="absolute top-full left-0 z-30 mt-1 flex min-w-52 flex-col rounded-md border border-line bg-surface-3 p-1 shadow-2">
          {item(t('editor.tabsMenu.new'), onNew)}
          {item(t('editor.tabsMenu.open'), onOpen)}
        </div>
      ) : null}
    </div>
  );
}

/** The tab being dragged to a new place, kept apart from a dragged piece: a piece over a
 *  tab opens its pack, a tab over a tab takes its place. */
let draggedTab: string | null = null;

/** SIQuester's document tabs: one per open pack, a dot while it has unsaved changes. A tab
 *  drags along the row to a new place, as in Chrome (D-127). */
export function PackTabs({
  packs,
  activeId,
  onSelect,
  onClose,
  onMove,
  onNew,
  onOpen,
}: {
  packs: EditorPack[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onMove: (id: string, index: number) => void;
  onNew: () => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState<string | null>(null);
  if (packs.length === 0) return null;

  return (
    <div className="flex shrink-0 items-end gap-1 border-b border-line-subtle px-3 pt-2">
      <div role="tablist" className="flex min-w-0 gap-1 overflow-x-auto">
        {packs.map((pack, index) => {
          const title = packTitle(pack.history.present) || pack.fileName;
          const active = pack.id === activeId;
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: dragging is the mouse's way to order tabs; the order changes nothing else
            <div
              key={pack.id}
              draggable
              onDragStart={(event) => {
                draggedTab = pack.id;
                setDragging(pack.id);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', title);
              }}
              onDragEnd={() => {
                draggedTab = null;
                setDragging(null);
              }}
              onDragOver={(event) => {
                // The row reorders as the tab passes over the others, as Chrome's does.
                if (draggedTab === null) return;
                event.preventDefault();
                if (draggedTab !== pack.id) onMove(draggedTab, index);
              }}
              onDrop={(event) => {
                if (draggedTab !== null) event.preventDefault();
              }}
              className={cn(
                'flex max-w-64 items-center gap-1 rounded-t-md border border-b-0 pl-3',
                active ? 'border-line bg-surface-2 text-fg' : 'border-transparent text-fg-muted',
                dragging === pack.id && 'opacity-60',
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                title={pack.fileName}
                className="flex min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent py-2 font-semibold text-sm text-inherit"
                onClick={() => onSelect(pack.id)}
                onDragOver={(event) => {
                  // A piece dragged over another pack's tab opens that pack to drop it in (D-110).
                  const piece = draggedPiece();
                  if (!piece || piece.packId === pack.id) return;
                  event.preventDefault();
                  if (!active) onSelect(pack.id);
                }}
              >
                <span className="truncate">{title}</span>
                {isDirty(pack) ? (
                  <span
                    role="img"
                    aria-label={t('editor.unsavedMark')}
                    className="size-2 shrink-0 rounded-full bg-gold-400"
                  />
                ) : null}
              </button>
              <IconButton
                icon="x"
                size="sm"
                variant="quiet"
                label={t('editor.closePack', { name: title })}
                onClick={() => onClose(pack.id)}
              />
            </div>
          );
        })}
      </div>
      <NewOrOpenMenu onNew={onNew} onOpen={onOpen} />
    </div>
  );
}
