import type { ReactNode } from 'react';
import { InfoHint } from '@/components/forms/InfoHint';
import { cn } from '@/lib/cn';

export interface FormRowProps {
  label: ReactNode;
  /** What the setting does, behind an «i» next to the label. */
  hint?: string;
  /** Use `start` when the field is taller than one line. */
  align?: 'center' | 'start';
  children?: ReactNode;
  className?: string;
}

/** Label on the left, control filling the rest. Stacks on a narrow screen without
 *  hiding anything. */
export function FormRow({ label, hint, align = 'center', children, className }: FormRowProps) {
  return (
    <div
      className={cn(
        'flex w-full min-w-0 flex-wrap gap-x-4 gap-y-2 rounded-md border border-line-subtle bg-surface-2 px-4 py-3 shadow-[var(--inner-top)]',
        align === 'start' ? 'items-start' : 'items-center',
        className,
      )}
    >
      <div className="flex min-w-0 max-w-full flex-1 basis-[130px] items-center gap-1 font-ui text-base font-semibold text-fg">
        <span className="min-w-0">{label}</span>
        {hint ? <InfoHint text={hint} /> : null}
      </div>
      <div className="min-w-0 flex-2 basis-60">{children}</div>
    </div>
  );
}
