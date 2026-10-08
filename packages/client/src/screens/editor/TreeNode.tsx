import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';

/** One row of SIQuester's tree: a chevron for what is under it, its title (which opens
 *  its properties), and its actions at the right end, shown on hover or focus. */
export function TreeNode({
  title,
  actions,
  details,
  children,
  defaultOpen = false,
}: {
  title: ReactNode;
  actions?: ReactNode;
  details: ReactNode;
  children?: ReactNode;
  defaultOpen?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(false);

  return (
    <li className="flex flex-col">
      <div className="group flex min-h-9 items-center gap-1 rounded-sm pr-1 hover:bg-white/4">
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
          title={t('editor.tree.details')}
          className={cn(
            'flex min-w-0 flex-1 cursor-pointer items-baseline gap-3 rounded-sm border-0 bg-transparent px-1 py-1 text-left text-fg',
            editing && 'text-gold-300',
          )}
          onClick={() => setEditing((was) => !was)}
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
        <ul className="flex flex-col border-line-subtle border-l pl-5 ml-4">{children}</ul>
      ) : null}
    </li>
  );
}
