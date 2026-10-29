import type { SelectHTMLAttributes } from 'react';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

/** The platform's own picker, drawn as the app's field: as wide as its longest choice (never
 *  wider than its row), with room on the right for its own arrow. */
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn('relative inline-flex max-w-full', className)}>
      <select
        {...rest}
        className="min-h-11 w-full min-w-40 appearance-none truncate rounded-md border border-line bg-sunken py-0 pr-11 pl-3 text-fg text-sm outline-none focus:border-(--focus-ring) focus:shadow-[var(--ring-focus)]"
      >
        {children}
      </select>
      <Icon
        name="chevron-down"
        size={16}
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-fg-muted"
      />
    </div>
  );
}
