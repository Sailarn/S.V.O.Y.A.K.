import type { ItemPath } from '@svoyak/siq/document';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import {
  ItemActions,
  PackFields,
  QuestionProperties,
  RoundProperties,
  ThemeProperties,
} from '@/screens/editor/PackTree';
import { samePath, usePack } from '@/screens/editor/packEditing';
import { useDragPiece, useDropTarget } from '@/screens/editor/useDragPiece';

const DROPPING = 'border-gold-300 border-solid bg-white/6';

const SELECTED = 'border-gold-300 shadow-[0_0_0_2px_var(--accent)]';

/** A «+» tile: adds a question to a theme, a theme to a round, a round to the pack. A piece
 *  dragged here, from this pack or another, lands at the end of `target` (D-121, D-125). */
export function AddTile({
  label,
  target,
  wide = false,
  onClick,
}: {
  label: string;
  target: ItemPath;
  wide?: boolean;
  onClick: () => void;
}) {
  const { dropping, handlers } = useDropTarget(target);
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...handlers}
      className={cn(
        'flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm border border-line-subtle border-dashed bg-transparent text-fg-muted text-sm hover:border-line hover:text-fg',
        wide ? 'w-48 px-3 py-2' : 'w-12',
        dropping && DROPPING,
      )}
      onClick={onClick}
    >
      <Icon name="plus" size={16} />
      {wide ? label : null}
    </button>
  );
}

/** A round's, theme's or question's button on the board: it selects the item, drags to
 *  another pack's tab or another place on this board, and takes a piece dropped on it. */
export function PieceButton({
  path,
  className,
  children,
  title,
}: {
  path: ItemPath;
  className: string;
  children: ReactNode;
  title?: string;
}) {
  const { selected, select } = usePack();
  const { dropping, handlers, dragHandlers } = useDragPiece(path);
  const chosen = selected !== null && samePath(selected, path);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      title={title}
      {...dragHandlers}
      {...handlers}
      className={cn(className, chosen && SELECTED, dropping && DROPPING)}
      onClick={() => select(path)}
    >
      {children}
    </button>
  );
}

/** What the panel on the right shows for the selected item: a question, a theme, a round, or
 *  the pack — and, for all but the pack, its actions with delete. */
export function SelectedProperties() {
  const { t } = useTranslation();
  const { selected, select } = usePack();
  if (selected === null) return <p className="text-fg-muted text-sm">{t('editor.tiles.choose')}</p>;
  const key = selected.join('.');
  let properties: ReactNode;
  if (selected.length === 3) properties = <QuestionProperties key={key} path={selected} />;
  else if (selected.length === 2) properties = <ThemeProperties key={key} path={selected} />;
  else if (selected.length === 1) properties = <RoundProperties key={key} path={selected} />;
  else properties = <PackFields key={key} />;
  return (
    <>
      {selected.length > 0 ? (
        <div className="flex gap-0.5 self-end">
          <ItemActions path={selected} onRemoved={() => select(null)} />
        </div>
      ) : null}
      {properties}
    </>
  );
}
