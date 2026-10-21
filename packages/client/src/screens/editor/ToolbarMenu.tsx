import { type ReactNode, useCallback, useState } from 'react';
import { cn } from '@/lib/cn';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';

export interface MenuItem {
  label: string;
  onClick: () => void;
}

/** A small menu under its button, closing on a pick, a press outside, or Escape. `button` is
 *  drawn with whether the menu is open and how to flip it. */
export function ToolbarMenu({
  button,
  items,
  className,
  width,
}: {
  button: (menu: { open: boolean; toggle: () => void }) => ReactNode;
  items: readonly MenuItem[];
  className?: string;
  /** The menu's least width, as a Tailwind class. */
  width: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const menuRef = useCloseOnOutsidePress<HTMLDivElement>(open, close);
  useEscapeKey(close);
  return (
    <div ref={menuRef} className={cn('relative', className)}>
      {button({ open, toggle: () => setOpen((was) => !was) })}
      {open ? (
        <div
          className={cn(
            'absolute top-full left-0 z-20 mt-1 flex flex-col rounded-md border border-line bg-surface-3 p-1 shadow-2',
            width,
          )}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className="cursor-pointer rounded-sm border-0 bg-transparent px-3 py-2 text-left text-fg text-sm hover:bg-white/6"
              onClick={() => {
                close();
                item.onClick();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
