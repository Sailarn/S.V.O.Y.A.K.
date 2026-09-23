import type { ReactNode } from 'react';
import { InfoHint } from '@/components/forms/InfoHint';
import { cn } from '@/lib/cn';

export interface FormRowProps {
  label: ReactNode;
  /** What the setting does, behind an «i» next to the label. */
  hint?: string;
  /** Use `start` when the field is taller than one line. */
  align?: 'center' | 'start';
  /** `fill` (the default) gives a field or a slider the room it needs; `fit` keeps a
   *  compact control — a switch, a picker — at its own width against the right edge. */
  control?: 'fill' | 'fit';
  children?: ReactNode;
  className?: string;
}

/** Label on the left, control filling the rest. Stacks on a narrow screen without
 *  hiding anything. */
export function FormRow({
  label,
  hint,
  align = 'center',
  control = 'fill',
  children,
  className,
}: FormRowProps) {
  return (
    <div
      className={cn(
        // `relative`: the row is what an «i»'s description opens against (`InfoHint`).
        'relative flex w-full min-w-0 flex-wrap justify-between gap-x-4 gap-y-2 rounded-md border border-line-subtle bg-surface-2 px-4 py-3 shadow-[var(--inner-top)]',
        align === 'start' ? 'items-start' : 'items-center',
        className,
      )}
    >
      <div className="flex min-w-0 max-w-full flex-1 basis-[130px] items-center gap-1 font-ui text-sm font-semibold text-fg">
        <span className="min-w-0">{label}</span>
        {hint ? <InfoHint text={hint} /> : null}
      </div>
      <div className={control === 'fit' ? 'shrink-0' : 'min-w-0 flex-2 basis-60'}>{children}</div>
    </div>
  );
}
