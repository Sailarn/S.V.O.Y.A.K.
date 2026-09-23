import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

/** One line of the host's menu (handoff: `sv-trow`): what it does and one line on how,
 *  then a chevron — or whatever control it carries in its place, such as a switch. */
export function ToolRow({
  icon,
  title,
  hint,
  danger = false,
  disabled = false,
  trailing,
  onClick,
}: {
  icon: IconName;
  title: string;
  hint: string;
  danger?: boolean;
  /** Not reachable right now; the hint says why. */
  disabled?: boolean;
  trailing?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md border border-line-subtle bg-sunken px-3 py-2 text-left text-fg-secondary hover:text-fg',
        danger ? 'hover:border-red-400' : 'hover:border-accent',
        disabled &&
          'cursor-not-allowed opacity-50 hover:border-line-subtle hover:text-fg-secondary',
      )}
    >
      <span className={cn('flex shrink-0', danger && 'text-red-300')}>
        <Icon name={icon} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className={cn('font-semibold', danger ? 'text-red-300' : 'text-fg')}>{title}</span>
        <span className="text-fg-muted text-sm text-pretty">{hint}</span>
      </span>
      {trailing ?? <Icon name="chevron-right" size={16} />}
    </button>
  );
}
